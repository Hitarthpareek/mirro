const notificationsService = require('../services/notifications.service');
const { addClient } = require('../services/sse.service');

async function streamNotifications(req, res) {
  const unreadCount = await notificationsService.getUnreadCount(req.auth.userId);
  const cleanup = addClient(req.auth.userId, res, { unreadCount });

  req.on('close', cleanup);
}

async function listNotifications(req, res) {
  const unreadOnly = String(req.query.unreadOnly).toLowerCase() === 'true';
  const data = await notificationsService.listNotifications(req.auth.userId, {
    limit: req.query.limit,
    unreadOnly,
  });

  res.status(200).json({
    success: true,
    data,
  });
}

async function getUnreadCount(req, res) {
  const unreadCount = await notificationsService.getUnreadCount(req.auth.userId);

  res.status(200).json({
    success: true,
    data: { unreadCount },
  });
}

async function markRead(req, res) {
  const data = await notificationsService.markRead(req.auth.userId, req.params.notificationId);

  res.status(200).json({
    success: true,
    data,
  });
}

async function markAllRead(req, res) {
  const data = await notificationsService.markAllRead(req.auth.userId);

  res.status(200).json({
    success: true,
    data,
  });
}

module.exports = {
  streamNotifications,
  listNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
};
