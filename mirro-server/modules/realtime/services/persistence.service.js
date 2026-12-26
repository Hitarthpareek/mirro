const Y = require('yjs');
const { prisma } = require('../../../lib/prisma');

const PERSISTENCE_LOAD_ORIGIN = 'persistence-load';
const DEFAULT_SNAPSHOT_THRESHOLD = 100;
const KEEP_COMPACTION_SNAPSHOTS = 2;

function getSnapshotThreshold() {
  const raw = Number(process.env.SNAPSHOT_UPDATE_THRESHOLD);
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_SNAPSHOT_THRESHOLD;
}

// Track in-flight board_updates writes per board so store/shutdown can await them cleanly
const pendingWrites = new Map();

async function loadBoardState(boardId, document) {
  const latestSnapshot = await prisma.boardSnapshot.findFirst({
    where: { boardId },
    orderBy: [{ lastUpdateId: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      data: true,
      lastUpdateId: true,
    },
  });

  const afterUpdateId = latestSnapshot ? latestSnapshot.lastUpdateId : 0n;

  const updates = await prisma.boardUpdate.findMany({
    where: {
      boardId,
      id: { gt: afterUpdateId },
    },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      data: true,
    },
  });

  // Apply snapshot + subsequent incremental updates inside one transaction marked with load origin
  document.transact(() => {
    if (latestSnapshot?.data && latestSnapshot.data.byteLength > 0) {
      Y.applyUpdate(document, new Uint8Array(latestSnapshot.data), PERSISTENCE_LOAD_ORIGIN);
    }

    for (const row of updates) {
      if (row.data && row.data.byteLength > 0) {
        Y.applyUpdate(document, new Uint8Array(row.data), PERSISTENCE_LOAD_ORIGIN);
      }
    }
  }, PERSISTENCE_LOAD_ORIGIN);

  return {
    snapshotId: latestSnapshot?.id || null,
    lastUpdateId: afterUpdateId,
    appliedUpdates: updates.length,
  };
}

function appendBoardUpdate({ boardId, userId, update, origin = 'client' }) {
  const bytes = new Uint8Array(update);
  if (bytes.byteLength === 0) return Promise.resolve();

  const writePromise = prisma.boardUpdate
    .create({
      data: {
        boardId,
        userId: userId || null,
        data: bytes,
        origin,
      },
      select: { id: true },
    })
    .catch((err) => {
      console.error(`[Realtime] Failed to persist board update for ${boardId}:`, err.message);
      throw err;
    });

  let boardPending = pendingWrites.get(boardId);
  if (!boardPending) {
    boardPending = new Set();
    pendingWrites.set(boardId, boardPending);
  }
  boardPending.add(writePromise);

  writePromise.finally(() => {
    boardPending.delete(writePromise);
    if (boardPending.size === 0) {
      pendingWrites.delete(boardId);
    }
  });

  return writePromise;
}

async function flushBoardUpdates(boardId) {
  const boardPending = pendingWrites.get(boardId);
  if (!boardPending || boardPending.size === 0) return;
  await Promise.allSettled([...boardPending]);
}

async function flushAllPendingUpdates() {
  const all = [];
  for (const set of pendingWrites.values()) {
    for (const promise of set) all.push(promise);
  }
  if (all.length === 0) return;
  await Promise.allSettled(all);
}

/**
 * Atomic per-board compaction job:
 * - Acquires a transaction-scoped PostgreSQL advisory lock keyed on boardId
 *   so concurrent compaction jobs never race (even across multiple server instances).
 * - Merges latest snapshot + subsequent board_updates purely from locked DB rows.
 * - Creates a COMPACTION snapshot, prunes compacted board_updates (id <= maxId),
 *   and keeps only the latest 2 COMPACTION snapshots (never touches VERSION / RESTORE).
 */
async function compactBoard({ boardId, userId = null, threshold } = {}) {
  await flushBoardUpdates(boardId);
  const resolvedThreshold = Number.isInteger(threshold) && threshold > 0 ? threshold : getSnapshotThreshold();

  return prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${`mirro-compact:${boardId}`}, 0)) AS locked
    `;
    if (!lockRows?.[0]?.locked) {
      return { skipped: true };
    }

    const latestSnapshot = await tx.boardSnapshot.findFirst({
      where: { boardId },
      orderBy: [{ lastUpdateId: 'desc' }, { createdAt: 'desc' }],
      select: { data: true, lastUpdateId: true },
    });

    const afterUpdateId = latestSnapshot ? latestSnapshot.lastUpdateId : 0n;

    const updates = await tx.boardUpdate.findMany({
      where: {
        boardId,
        id: { gt: afterUpdateId },
      },
      orderBy: { id: 'asc' },
      select: { id: true, data: true },
    });

    if (updates.length < resolvedThreshold) {
      return null;
    }

    const maxUpdateId = updates[updates.length - 1].id;
    const tempDoc = new Y.Doc();
    let snapshotBytes;
    try {
      if (latestSnapshot?.data && latestSnapshot.data.byteLength > 0) {
        Y.applyUpdate(tempDoc, new Uint8Array(latestSnapshot.data));
      }
      for (const row of updates) {
        if (row.data && row.data.byteLength > 0) {
          Y.applyUpdate(tempDoc, new Uint8Array(row.data));
        }
      }
      snapshotBytes = Y.encodeStateAsUpdate(tempDoc);
    } finally {
      tempDoc.destroy();
    }

    const snapshot = await tx.boardSnapshot.create({
      data: {
        boardId,
        data: snapshotBytes,
        lastUpdateId: maxUpdateId,
        kind: 'COMPACTION',
        createdBy: userId,
      },
      select: {
        id: true,
        lastUpdateId: true,
        kind: true,
      },
    });

    const deletedUpdates = await tx.boardUpdate.deleteMany({
      where: {
        boardId,
        id: { lte: maxUpdateId },
      },
    });

    // Keep latest KEEP_COMPACTION_SNAPSHOTS compaction rows; never touch VERSION / RESTORE
    const oldCompactions = await tx.boardSnapshot.findMany({
      where: { boardId, kind: 'COMPACTION' },
      orderBy: [{ lastUpdateId: 'desc' }, { createdAt: 'desc' }],
      skip: KEEP_COMPACTION_SNAPSHOTS,
      select: { id: true },
    });

    if (oldCompactions.length > 0) {
      await tx.boardSnapshot.deleteMany({
        where: { id: { in: oldCompactions.map((row) => row.id) } },
      });
    }

    return {
      ...snapshot,
      compactedUpdates: updates.length,
      prunedUpdates: deletedUpdates.count,
      prunedCompactions: oldCompactions.length,
    };
  });
}

async function maybeCreateCompactionSnapshot({ boardId, userId = null }) {
  return compactBoard({ boardId, userId });
}

module.exports = {
  PERSISTENCE_LOAD_ORIGIN,
  getSnapshotThreshold,
  loadBoardState,
  appendBoardUpdate,
  flushBoardUpdates,
  flushAllPendingUpdates,
  compactBoard,
  maybeCreateCompactionSnapshot,
};
