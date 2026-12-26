const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { BOARD_OWNER_SELECT } = require('../../boards/utils/boardAccess.util');
const { validateWorkspaceId } = require('./validation.util');

/**
 * Single source of truth for workspace access checks.
 * Returns { workspace, role } where role is 'OWNER' | 'EDITOR' | 'VIEWER'.
 * Throws 400 (invalid UUID), 404 (not found / deleted), or 403 (no access / insufficient role).
 */
async function getWorkspaceAccess(workspaceId, userId, allowedRoles) {
  validateWorkspaceId(workspaceId);

  const workspace = await prisma.workspace.findFirst({
    where: { id: workspaceId, deletedAt: null },
    select: {
      id: true,
      name: true,
      description: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
      creator: { select: BOARD_OWNER_SELECT },
      access: {
        where: { userId },
        select: { id: true, role: true },
        take: 1,
      },
    },
  });

  if (!workspace) {
    throw new AppError('Workspace not found', 404, 'WORKSPACE_NOT_FOUND');
  }

  let role = null;
  if (workspace.access.length > 0) {
    role = workspace.access[0].role;
  } else if (workspace.createdBy === userId) {
    role = 'OWNER';
  }

  if (!role) {
    throw new AppError('You do not have access to this workspace', 403, 'FORBIDDEN');
  }

  if (Array.isArray(allowedRoles) && !allowedRoles.includes(role)) {
    throw new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN');
  }

  const { access: _access, ...cleanWorkspace } = workspace;
  return { workspace: cleanWorkspace, role };
}

module.exports = {
  getWorkspaceAccess,
};
