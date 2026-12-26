const clientsByUser = new Map();

const HEARTBEAT_INTERVAL_MS = 25000;

function writeEvent(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Connection likely closing; cleaned up by 'close' listener
  }
}

function addClient(userId, res, initialPayload = {}) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let userClients = clientsByUser.get(userId);
  if (!userClients) {
    userClients = new Set();
    clientsByUser.set(userId, userClients);
  }
  userClients.add(res);

  writeEvent(res, 'connected', initialPayload);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, HEARTBEAT_INTERVAL_MS);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  const cleanup = () => {
    clearInterval(heartbeat);
    const set = clientsByUser.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) {
        clientsByUser.delete(userId);
      }
    }
  };

  return cleanup;
}

function emitToUser(userId, event, data) {
  const userClients = clientsByUser.get(userId);
  if (!userClients || userClients.size === 0) return 0;

  let sent = 0;
  for (const res of userClients) {
    writeEvent(res, event, data);
    sent += 1;
  }
  return sent;
}

module.exports = {
  addClient,
  emitToUser,
};
