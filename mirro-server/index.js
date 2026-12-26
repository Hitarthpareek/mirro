require('dotenv/config');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const authRoutes = require('./modules/auth/routes/auth.routes');
const passwordRoutes = require('./modules/auth/routes/password.routes');
const boardsRoutes = require('./modules/boards/routes/boards.routes');
const workspacesRoutes = require('./modules/workspaces/routes/workspaces.routes');
const commentsRoutes = require('./modules/comments/routes/comments.routes');
const notificationsRoutes = require('./modules/notifications/routes/notifications.routes');
const aiRoutes = require('./modules/ai/routes/ai.routes');
const { startAiEventBridge, closeAiQueue } = require('./modules/ai/services/queue.service');
const { startAiWorker, stopAiWorker } = require('./modules/ai/worker');
const { evalSessionRoutes, evalObjectsRoutes } = require('./modules/eval/routes/eval.routes');
const { startRealtimeServer, stopRealtimeServer } = require('./modules/realtime/services/hocuspocus.service');
const { notFoundHandler, errorHandler } = require('./shared/middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 3000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const ENABLE_EVAL_HOOKS = String(process.env.ENABLE_EVAL_HOOKS).trim().toLowerCase() === 'true';
const CLIENT_DIST_DIR = path.resolve(__dirname, '../mirro-client/dist');
const CLIENT_INDEX_HTML = path.join(CLIENT_DIST_DIR, 'index.html');
const HAS_CLIENT_BUILD = fs.existsSync(CLIENT_INDEX_HTML);

// Trust reverse proxy headers (Render / Railway / Nginx) so HTTPS cookies & IPs work accurately
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Feature modules
app.use('/api/auth', authRoutes);
app.use('/api/auth', passwordRoutes);

// Test hooks module (strictly gated behind ENABLE_EVAL_HOOKS=true)
if (ENABLE_EVAL_HOOKS) {
  app.use('/api/eval', evalSessionRoutes);
  app.use('/api/boards', evalObjectsRoutes);
  console.log('Eval test hooks enabled (ENABLE_EVAL_HOOKS=true)');
}

app.use('/api/boards', commentsRoutes);
app.use('/api/boards', aiRoutes);
app.use('/api/boards', boardsRoutes);
app.use('/api/workspaces', workspacesRoutes);
app.use('/api/notifications', notificationsRoutes);

// Serve built React frontend (mirro-client/dist) from the same server in production
if (HAS_CLIENT_BUILD) {
  app.use(express.static(CLIENT_DIST_DIR));

  // Express 5-safe SPA fallback for client routes (/boards/:id, /workspaces/:id, /login, etc.)
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path === '/ws' ||
      req.path.startsWith('/ws/') ||
      req.path === '/health'
    ) {
      return next();
    }
    return res.sendFile(CLIENT_INDEX_HTML);
  });

  console.log(`Serving frontend build from ${CLIENT_DIST_DIR}`);
}

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

const httpServer = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// Attach Hocuspocus WebSocket server directly onto Express httpServer at /ws (single port for Render)
startRealtimeServer({ httpServer, path: '/ws' }).catch((err) => {
  console.error('[Realtime] Failed to start Hocuspocus server:', err);
  process.exit(1);
});

startAiEventBridge().catch((err) => {
  console.error('[AI] Failed to start Redis pub/sub bridge:', err.message);
});

if (String(process.env.START_AI_WORKER).trim().toLowerCase() === 'true') {
  startAiWorker();
}

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);
  await stopAiWorker();
  await closeAiQueue();
  await stopRealtimeServer();
  httpServer.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
