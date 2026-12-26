const Y = require('yjs');
const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { getRealtimeServer } = require('../../realtime/services/hocuspocus.service');
const { flushBoardUpdates, loadBoardState } = require('../../realtime/services/persistence.service');
const { BOARD_OWNER_SELECT, getBoardAccess } = require('../utils/boardAccess.util');
const { validateVersionId } = require('../utils/validation.util');

const VERSION_WRITE_ROLES = ['OWNER', 'EDITOR'];

const VERSION_SELECT = {
  id: true,
  boardId: true,
  kind: true,
  name: true,
  lastUpdateId: true,
  createdBy: true,
  createdAt: true,
  creator: { select: BOARD_OWNER_SELECT },
};

function serializeVersion(row) {
  return {
    ...row,
    lastUpdateId: row.lastUpdateId.toString(),
  };
}

async function encodeCurrentBoardState(boardId) {
  await flushBoardUpdates(boardId);

  const server = getRealtimeServer();
  let bytes;

  if (server?.hocuspocus) {
    const connection = await server.hocuspocus.openDirectConnection(`board:${boardId}`, {
      boardId,
      source: 'direct',
      origin: 'rest',
    });
    try {
      await connection.transact((doc) => {
        bytes = Y.encodeStateAsUpdate(doc);
      });
    } finally {
      await connection.disconnect({ unloadImmediately: false });
    }
  } else {
    const tempDoc = new Y.Doc();
    try {
      await loadBoardState(boardId, tempDoc);
      bytes = Y.encodeStateAsUpdate(tempDoc);
    } finally {
      tempDoc.destroy();
    }
  }

  const maxStats = await prisma.boardUpdate.aggregate({
    where: { boardId },
    _max: { id: true },
  });
  const latestSnap = await prisma.boardSnapshot.findFirst({
    where: { boardId },
    orderBy: [{ lastUpdateId: 'desc' }, { createdAt: 'desc' }],
    select: { lastUpdateId: true },
  });

  const maxUpdateId = maxStats._max.id ?? 0n;
  const maxSnapId = latestSnap?.lastUpdateId ?? 0n;
  const lastUpdateId = maxUpdateId > maxSnapId ? maxUpdateId : maxSnapId;

  return { bytes, lastUpdateId };
}

function applyObjectsDiff(liveDoc, targetDoc) {
  const liveObjects = liveDoc.getMap('objects');
  const targetObjects = targetDoc.getMap('objects');

  // 1. Remove objects that did not exist in the target version
  const toDelete = [];
  liveObjects.forEach((_, id) => {
    if (!targetObjects.has(id)) {
      toDelete.push(id);
    }
  });
  for (const id of toDelete) {
    liveObjects.delete(id);
  }

  // 2. Restore missing objects or diff existing objects field-by-field
  targetObjects.forEach((targetVal, id) => {
    if (!(targetVal instanceof Y.Map)) return;
    const liveVal = liveObjects.get(id);

    if (!(liveVal instanceof Y.Map)) {
      const clone = new Y.Map();
      targetVal.forEach((v, k) => clone.set(k, v));
      liveObjects.set(id, clone);
      return;
    }

    const keysToRemove = [];
    liveVal.forEach((_, k) => {
      if (!targetVal.has(k)) keysToRemove.push(k);
    });
    for (const k of keysToRemove) liveVal.delete(k);

    targetVal.forEach((v, k) => {
      if (liveVal.get(k) !== v) {
        liveVal.set(k, v);
      }
    });
  });
}

async function listVersions(boardId, userId) {
  await getBoardAccess(boardId, userId);

  const rows = await prisma.boardSnapshot.findMany({
    where: {
      boardId,
      kind: { in: ['VERSION', 'RESTORE'] },
    },
    select: VERSION_SELECT,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return rows.map(serializeVersion);
}

async function saveVersion(boardId, userId, { name }) {
  await getBoardAccess(boardId, userId, VERSION_WRITE_ROLES);

  const { bytes, lastUpdateId } = await encodeCurrentBoardState(boardId);
  const label = name || `Version ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;

  const created = await prisma.boardSnapshot.create({
    data: {
      boardId,
      data: bytes,
      lastUpdateId,
      kind: 'VERSION',
      name: label,
      createdBy: userId,
    },
    select: VERSION_SELECT,
  });

  return serializeVersion(created);
}

async function restoreVersion(boardId, user, versionId) {
  const { role } = await getBoardAccess(boardId, user.id, VERSION_WRITE_ROLES);
  validateVersionId(versionId);

  const target = await prisma.boardSnapshot.findFirst({
    where: {
      id: versionId,
      boardId,
      kind: { in: ['VERSION', 'RESTORE'] },
    },
    select: {
      ...VERSION_SELECT,
      data: true,
    },
  });

  if (!target) {
    throw new AppError('Version not found', 404, 'VERSION_NOT_FOUND');
  }

  const server = getRealtimeServer();
  if (!server?.hocuspocus) {
    throw new AppError('Realtime server is not running', 503, 'REALTIME_UNAVAILABLE');
  }

  // 1. Save a safety RESTORE snapshot of the current board state so restore itself can be undone
  const current = await encodeCurrentBoardState(boardId);
  const backupName = `Before restoring "${target.name || 'version'}"`.slice(0, 120);
  const undoSnapshot = await prisma.boardSnapshot.create({
    data: {
      boardId,
      data: current.bytes,
      lastUpdateId: current.lastUpdateId,
      kind: 'RESTORE',
      name: backupName,
      createdBy: user.id,
    },
    select: VERSION_SELECT,
  });

  // 2. Decode target snapshot and apply explicit CRDT diff live through Hocuspocus
  const targetDoc = new Y.Doc();
  try {
    if (target.data && target.data.byteLength > 0) {
      Y.applyUpdate(targetDoc, new Uint8Array(target.data));
    }

    const connection = await server.hocuspocus.openDirectConnection(`board:${boardId}`, {
      user,
      boardId,
      role,
      source: 'direct',
      origin: 'restore',
    });

    try {
      await connection.transact((liveDoc) => {
        applyObjectsDiff(liveDoc, targetDoc);
      });
    } finally {
      await connection.disconnect({ unloadImmediately: false });
    }
  } finally {
    targetDoc.destroy();
  }

  const { data: _omitted, ...cleanTarget } = target;
  return {
    restoredVersion: serializeVersion(cleanTarget),
    undoSnapshot: serializeVersion(undoSnapshot),
  };
}

module.exports = {
  listVersions,
  saveVersion,
  restoreVersion,
};
