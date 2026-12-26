const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { isValidUuid } = require('../../auth/utils/validation.util');
const { emitToUser } = require('./sse.service');

const NOTIFICATION_INCLUDE = {
  actor: {
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
    },
  },
  board: {
    select: {
      id: true,
      title: true,
    },
  },
};

async function getUnreadCount(userId) {
  return prisma.notification.count({
    where: { userId, readAt: null },
  });
}

async function createNotification({ userId, type, actorId = null, boardId = null, commentId = null, payload = {} }) {
  const notification = await prisma.notification.create({
    data: {
      userId,
      type,
      actorId,
      boardId,
      commentId,
      payload,
    },
    include: NOTIFICATION_INCLUDE,
  });

  const unreadCount = await getUnreadCount(userId);

  // Push live to all open SSE connections for this recipient
  emitToUser(userId, 'notification', { notification, unreadCount });

  return { notification, unreadCount };
}

async function listNotifications(userId, { limit = 30, unreadOnly = false } = {}) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      include: NOTIFICATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    }),
    getUnreadCount(userId),
  ]);

  return { notifications, unreadCount };
}

async function markRead(userId, notificationId) {
  if (!isValidUuid(notificationId)) {
    throw new AppError('Invalid notification ID', 400, 'INVALID_ID');
  }

  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
    select: { id: true, readAt: true },
  });

  if (!existing) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  const notification = existing.readAt
    ? await prisma.notification.findUnique({ where: { id: existing.id }, include: NOTIFICATION_INCLUDE })
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
        include: NOTIFICATION_INCLUDE,
      });

  const unreadCount = await getUnreadCount(userId);
  emitToUser(userId, 'unread_count', { unreadCount });

  return { notification, unreadCount };
}

async function markAllRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });

  emitToUser(userId, 'unread_count', { unreadCount: 0 });
  return { markedCount: result.count, unreadCount: 0 };
}

module.exports = {
  getUnreadCount,
  createNotification,
  listNotifications,
  markRead,
  markAllRead,
};
