const { WebSocketServer } = require('ws');
const { Server } = require('@hocuspocus/server');
const {
  parseBoardIdFromDocumentName,
  canWriteRole,
  verifyRealtimeAccess,
} = require('../utils/realtimeAuth.util');
const {
  PERSISTENCE_LOAD_ORIGIN,
  loadBoardState,
  appendBoardUpdate,
  flushAllPendingUpdates,
  maybeCreateCompactionSnapshot,
} = require('./persistence.service');

let activeServer = null;
let activeWss = null;
let attachedHttpServer = null;
let attachedUpgradeHandler = null;

function createRealtimeServer({ port } = {}) {
  const resolvedPort = Number(port ?? process.env.HOCUSPOCUS_PORT) || 1234;

  return new Server({
    port: resolvedPort,
    quiet: true,
    debounce: 1000,
    maxDebounce: 5000,

    async onAuthenticate(data) {
      const auth = await verifyRealtimeAccess(data.token, data.documentName);
      if (auth.readOnly) {
        data.connectionConfig.readOnly = true;
      }

      return {
        user: auth.user,
        boardId: auth.boardId,
        role: auth.role,
      };
    },

    async onLoadDocument(data) {
      const boardId = data.context?.boardId || parseBoardIdFromDocumentName(data.documentName);
      await loadBoardState(boardId, data.document);
    },

    async onChange(data) {
      if (data.transactionOrigin === PERSISTENCE_LOAD_ORIGIN) return;
      if (!data.update || data.update.byteLength === 0) return;

      const isDirectConnection = data.context?.source === 'direct';
      if (data.connection) {
        if (data.connection.readOnly) return;
      } else if (!isDirectConnection) {
        return;
      }

      if (!canWriteRole(data.context?.role)) return;

      const boardId = data.context?.boardId || parseBoardIdFromDocumentName(data.documentName);
      const origin = data.context?.origin || 'client';

      await appendBoardUpdate({
        boardId,
        userId: data.context?.user?.id || null,
        update: data.update,
        origin,
      });
    },

    async onStoreDocument(data) {
      const boardId = data.context?.boardId || parseBoardIdFromDocumentName(data.documentName);
      await maybeCreateCompactionSnapshot({
        boardId,
        document: data.document,
        userId: data.context?.user?.id || null,
      });
    },

    async onListen(data) {
      console.log(`Hocuspocus realtime server running on ws://localhost:${data.port}`);
    },
  });
}

function getRealtimeServer() {
  return activeServer;
}

/**
 * Starts Hocuspocus either:
 * - Attached to an existing Express `httpServer` on `path` (default `/ws`) — single-port for Render/Railway
 * - Standalone on `port` / `HOCUSPOCUS_PORT` (default `1234`) when `httpServer` is omitted
 */
async function startRealtimeServer(options = {}) {
  if (activeServer) return activeServer;

  const { httpServer, path = '/ws', port } = options;
  activeServer = createRealtimeServer({ port });

  if (httpServer) {
    const wss = new WebSocketServer({ noServer: true });
    const upgradeHandler = (request, socket, head) => {
      const pathname = (request.url || '').split('?')[0];
      if (pathname !== path && !pathname.startsWith(`${path}/`)) {
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        const clientConnection = activeServer.hocuspocus.handleConnection(ws, request);

        ws.on('pong', () => {
          clientConnection.touch();
        });

        ws.on('message', (data) => {
          const bytes = Buffer.isBuffer(data)
            ? new Uint8Array(data)
            : new Uint8Array(Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data)]));
          clientConnection.handleMessage(bytes);
        });

        ws.on('close', (code, reason) => {
          clientConnection.handleClose({
            code,
            reason: reason ? reason.toString() : '',
          });
        });

        ws.on('error', () => {
          clientConnection.handleClose();
        });
      });
    };

    httpServer.on('upgrade', upgradeHandler);
    activeWss = wss;
    attachedHttpServer = httpServer;
    attachedUpgradeHandler = upgradeHandler;

    console.log(`Hocuspocus realtime attached on WebSocket path ${path}`);
    return activeServer;
  }

  await activeServer.listen();
  return activeServer;
}

async function stopRealtimeServer() {
  if (!activeServer) return;
  const serverToStop = activeServer;
  const wssToStop = activeWss;
  const httpServerToDetach = attachedHttpServer;
  const handlerToDetach = attachedUpgradeHandler;

  activeServer = null;
  activeWss = null;
  attachedHttpServer = null;
  attachedUpgradeHandler = null;

  if (httpServerToDetach && handlerToDetach) {
    httpServerToDetach.removeListener('upgrade', handlerToDetach);
  }
  if (wssToStop) {
    for (const client of wssToStop.clients) {
      try {
        client.close(1001, 'Server shutting down');
      } catch {
        // Ignore already-closed sockets
      }
    }
    await new Promise((resolve) => wssToStop.close(() => resolve()));
  }

  await flushAllPendingUpdates();
  if (httpServerToDetach) {
    await serverToStop.hocuspocus.destroy();
  } else {
    await serverToStop.destroy();
  }
}

module.exports = {
  createRealtimeServer,
  getRealtimeServer,
  startRealtimeServer,
  stopRealtimeServer,
};
