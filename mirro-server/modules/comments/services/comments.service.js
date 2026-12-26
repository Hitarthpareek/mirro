const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { getBoardAccess } = require('../../boards/utils/boardAccess.util');
const { createNotification } = require('../../notifications/services/notifications.service');
const { validateCommentId } = require('../utils/validation.util');

const COMMENT_AUTHOR_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
};

const COMMENT_INCLUDE = {
  author: { select: COMMENT_AUTHOR_SELECT },
  mentions: {
    select: {
      mentionedUserId: true,
      user: { select: COMMENT_AUTHOR_SELECT },
    },
  },
};

const COMMENT_WRITE_ROLES = ['OWNER', 'EDITOR', 'COMMENTER'];

function snippet(text, max = 140) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function listThreads(boardId, userId, { objectId, includeResolved = false } = {}) {
  await getBoardAccess(boardId, userId);

  const where = {
    boardId,
    parentId: null,
    deletedAt: null,
    ...(objectId ? { objectId } : {}),
    ...(includeResolved ? {} : { resolvedAt: null }),
  };

  return prisma.comment.findMany({
    where,
    include: {
      ...COMMENT_INCLUDE,
      replies: {
        where: { deletedAt: null },
        include: COMMENT_INCLUDE,
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

async function resolveValidMentionIds(board, authorId, candidateIds) {
  const filtered = candidateIds.filter((id) => id !== authorId);
  if (filtered.length === 0) return [];

  const memberRows = await prisma.boardMember.findMany({
    where: {
      boardId: board.id,
      userId: { in: filtered },
    },
    select: { userId: true },
  });

  const allowedSet = new Set([board.ownerId, ...memberRows.map((m) => m.userId)]);
  return filtered.filter((id) => allowedSet.has(id));
}

async function createComment(boardId, userId, { content, objectId, parentId, mentionedUserIds }) {
  const { board } = await getBoardAccess(boardId, userId, COMMENT_WRITE_ROLES);

  let parent = null;
  let resolvedObjectId = objectId;

  if (parentId) {
    parent = await prisma.comment.findFirst({
      where: { id: parentId, boardId, deletedAt: null },
      select: { id: true, parentId: true, authorId: true, objectId: true },
    });

    if (!parent) {
      throw new AppError('Parent comment not found', 404, 'COMMENT_NOT_FOUND');
    }
    if (parent.parentId !== null) {
      throw new AppError('Replies can only be added to top-level threads', 400, 'INVALID_PARENT');
    }
    resolvedObjectId = parent.objectId;
  }

  const validMentionIds = await resolveValidMentionIds(board, userId, mentionedUserIds);

  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: {
        boardId,
        objectId: resolvedObjectId,
        parentId: parent ? parent.id : null,
        authorId: userId,
        content,
      },
      include: COMMENT_INCLUDE,
    });

    if (validMentionIds.length > 0) {
      await tx.commentMention.createMany({
        data: validMentionIds.map((mentionedUserId) => ({
          commentId: created.id,
          mentionedUserId,
        })),
        skipDuplicates: true,
      });

      return tx.comment.findUnique({
        where: { id: created.id },
        include: COMMENT_INCLUDE,
      });
    }

    return created;
  });

  const preview = snippet(content);

  // Send live SSE notifications after the DB transaction commits
  const notificationJobs = validMentionIds.map((mentionedUserId) =>
    createNotification({
      userId: mentionedUserId,
      type: 'MENTION',
      actorId: userId,
      boardId: board.id,
      commentId: comment.id,
      payload: {
        boardTitle: board.title,
        objectId: resolvedObjectId,
        preview,
      },
    })
  );

  // Notify thread root author on reply (unless already notified via @mention)
  if (parent && parent.authorId !== userId && !validMentionIds.includes(parent.authorId)) {
    notificationJobs.push(
      createNotification({
        userId: parent.authorId,
        type: 'COMMENT_REPLY',
        actorId: userId,
        boardId: board.id,
        commentId: comment.id,
        payload: {
          boardTitle: board.title,
          objectId: resolvedObjectId,
          preview,
        },
      })
    );
  }

  if (notificationJobs.length > 0) {
    await Promise.allSettled(notificationJobs);
  }

  return comment;
}

async function setThreadResolved(boardId, userId, commentId, resolved) {
  await getBoardAccess(boardId, userId, COMMENT_WRITE_ROLES);
  validateCommentId(commentId);

  const comment = await prisma.comment.findFirst({
    where: { id: commentId, boardId, deletedAt: null },
    select: { id: true, parentId: true },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404, 'COMMENT_NOT_FOUND');
  }
  if (comment.parentId !== null) {
    throw new AppError('Only thread roots can be resolved', 400, 'INVALID_TARGET');
  }

  return prisma.comment.update({
    where: { id: comment.id },
    data: { resolvedAt: resolved ? new Date() : null },
    include: COMMENT_INCLUDE,
  });
}

async function deleteComment(boardId, userId, commentId) {
  const { role } = await getBoardAccess(boardId, userId, COMMENT_WRITE_ROLES);
  validateCommentId(commentId);

  const comment = await prisma.comment.findFirst({
    where: { id: commentId, boardId, deletedAt: null },
    select: { id: true, authorId: true },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404, 'COMMENT_NOT_FOUND');
  }
  if (role !== 'OWNER' && comment.authorId !== userId) {
    throw new AppError('You can only delete your own comments', 403, 'FORBIDDEN');
  }

  await prisma.comment.update({
    where: { id: comment.id },
    data: { deletedAt: new Date() },
  });
}

module.exports = {
  listThreads,
  createComment,
  setThreadResolved,
  deleteComment,
};
