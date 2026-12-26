const Y = require('yjs');
const { AppError } = require('../../../shared/utils/appError');
const { getRealtimeServer } = require('../../realtime/services/hocuspocus.service');
const { loadBoardState } = require('../../realtime/services/persistence.service');

function serializeYMapObject(id, yObj) {
  const raw = yObj.toJSON();
  return {
    id: raw.id || id,
    type: raw.type || 'rect',
    x: Number(raw.x) || 0,
    y: Number(raw.y) || 0,
    w: Number(raw.width ?? raw.w) || 180,
    h: Number(raw.height ?? raw.h) || 120,
    text: typeof raw.text === 'string' ? raw.text : '',
  };
}

/**
 * Reads live board objects from Hocuspocus if running, or falls back to
 * loading from PostgreSQL (useful when the BullMQ worker runs standalone).
 */
async function readBoardObjectsSnapshot(boardId) {
  const server = getRealtimeServer();
  if (server?.hocuspocus) {
    const connection = await server.hocuspocus.openDirectConnection(`board:${boardId}`, {
      boardId,
      source: 'direct',
      origin: 'ai',
    });
    try {
      let objects = [];
      await connection.transact((doc) => {
        const yObjects = doc.getMap('objects');
        yObjects.forEach((value, id) => {
          if (value instanceof Y.Map) {
            objects.push(serializeYMapObject(id, value));
          }
        });
      });
      return objects;
    } finally {
      await connection.disconnect({ unloadImmediately: false });
    }
  }

  const doc = new Y.Doc();
  try {
    await loadBoardState(boardId, doc);
    const objects = [];
    doc.getMap('objects').forEach((value, id) => {
      if (value instanceof Y.Map) {
        objects.push(serializeYMapObject(id, value));
      }
    });
    return objects;
  } finally {
    doc.destroy();
  }
}

async function applyUndoOnLiveBoard(boardId, user, role, { createdObjectIds = [], previousStates = {} }) {
  const server = getRealtimeServer();
  if (!server?.hocuspocus) {
    throw new AppError('Realtime server is not running', 503, 'REALTIME_UNAVAILABLE');
  }

  const connection = await server.hocuspocus.openDirectConnection(`board:${boardId}`, {
    user,
    boardId,
    role,
    source: 'direct',
    origin: 'ai',
  });

  try {
    await connection.transact((doc) => {
      const yObjects = doc.getMap('objects');

      // Delete objects created by the AI job
      for (const id of createdObjectIds) {
        yObjects.delete(id);
      }

      // Restore previous field values for objects modified by the AI job
      for (const [id, prev] of Object.entries(previousStates)) {
        const yObj = yObjects.get(id);
        if (!(yObj instanceof Y.Map) || !prev || typeof prev !== 'object') continue;
        for (const [key, value] of Object.entries(prev)) {
          if (key === 'id') continue;
          yObj.set(key, value);
        }
        yObj.set('updatedAt', Date.now());
      }
    });
  } finally {
    await connection.disconnect({ unloadImmediately: false });
  }
}

module.exports = {
  readBoardObjectsSnapshot,
  applyUndoOnLiveBoard,
};
