const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { PUBLIC_USER_SELECT } = require('../../auth/middleware/auth.middleware');
const { validateBoardId } = require('./validation.util');

const BOARD_OWNER_SELECT = {
  id: PUBLIC_USER_SELECT.id,
  name: PUBLIC_USER_SELECT.name,
  email: PUBLIC_USER_SELECT.email,
  avatarUrl: PUBLIC_USER_SELECT.avatarUrl,
};

/**
 * Single source of truth for board access checks.
 * Returns { board, role } where role is 'OWNER' | 'EDITOR' | 'COMMENTER' | 'VIEWER'.
 * Throws 400 (invalid UUID), 404 (not found / deleted), or 403 (no access / insufficient role).
 */
async function getBoardAccess(boardId, userId, allowedRoles) {
  validateBoardId(boardId);

  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
    select: {
      id: true,
      ownerId: true,
      title: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: BOARD_OWNER_SELECT },
      members: {
        where: { userId },
        select: { id: true, role: true },
        take: 1,
      },
      workspaceLinks: {
        where: {
          workspace: {
            deletedAt: null,
            access: { some: { userId } },
          },
        },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!board) {
    throw new AppError('Board not found', 404, 'BOARD_NOT_FOUND');
  }

  let role = null;
  if (board.ownerId === userId) {
    role = 'OWNER';
  } else if (board.members.length > 0) {
    role = board.members[0].role;
  } else if (board.workspaceLinks.length > 0) {
    // Workspace access grants default VIEWER access when no direct board permission exists
    role = 'VIEWER';
  }

  if (!role) {
    throw new AppError('You do not have access to this board', 403, 'FORBIDDEN');
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(role)) {
    throw new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN');
  }

  const { members: _members, workspaceLinks: _workspaceLinks, ...cleanBoard } = board;
  return { board: cleanBoard, role };
}

module.exports = {
  BOARD_OWNER_SELECT,
  getBoardAccess,
};
