const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { BOARD_OWNER_SELECT, getBoardAccess } = require('../../boards/utils/boardAccess.util');
const { validateBoardId } = require('../../boards/utils/validation.util');
const { getWorkspaceAccess } = require('../utils/workspaceAccess.util');
const { validateUserId } = require('../utils/validation.util');

const WORKSPACE_BOARD_WRITE_ROLES = ['OWNER', 'EDITOR'];

function serializeWorkspaceSummary(workspace, role) {
  return {
    id: workspace.id,
    name: workspace.name,
    description: workspace.description,
    createdBy: workspace.createdBy,
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
    creator: workspace.creator,
    role,
    boardCount: workspace._count?.boards ?? 0,
    memberCount: workspace._count?.access ?? 0,
  };
}

async function createWorkspace(userId, { name, description }) {
  const created = await prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      data: {
        name,
        description,
        createdBy: userId,
      },
      select: {
        id: true,
        name: true,
        description: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
        creator: { select: BOARD_OWNER_SELECT },
      },
    });

    await tx.workspaceAccess.create({
      data: {
        workspaceId: workspace.id,
        userId,
        role: 'OWNER',
        grantedBy: userId,
      },
    });

    return workspace;
  });

  return serializeWorkspaceSummary(
    { ...created, _count: { boards: 0, access: 1 } },
    'OWNER'
  );
}

async function listWorkspaces(userId) {
  const rows = await prisma.workspaceAccess.findMany({
    where: {
      userId,
      workspace: { deletedAt: null },
    },
    select: {
      role: true,
      workspace: {
        select: {
          id: true,
          name: true,
          description: true,
          createdBy: true,
          createdAt: true,
          updatedAt: true,
          creator: { select: BOARD_OWNER_SELECT },
          _count: {
            select: {
              boards: {
                where: { board: { deletedAt: null } },
              },
              access: true,
            },
          },
        },
      },
    },
    orderBy: { workspace: { updatedAt: 'desc' } },
  });

  const owned = [];
  const shared = [];

  for (const row of rows) {
    const summary = serializeWorkspaceSummary(row.workspace, row.role);
    if (row.role === 'OWNER') {
      owned.push(summary);
    } else {
      shared.push(summary);
    }
  }

  return { owned, shared };
}

async function getWorkspaceById(workspaceId, userId) {
  const { workspace, role } = await getWorkspaceAccess(workspaceId, userId);

  const [links, memberCount] = await Promise.all([
    prisma.workspaceBoard.findMany({
      where: {
        workspaceId,
        board: { deletedAt: null },
      },
      select: {
        id: true,
        createdAt: true,
        board: {
          select: {
            id: true,
            title: true,
            description: true,
            ownerId: true,
            createdAt: true,
            updatedAt: true,
            owner: { select: BOARD_OWNER_SELECT },
            members: {
              where: { userId },
              select: { role: true },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.workspaceAccess.count({ where: { workspaceId } }),
  ]);

  // Preserve any existing direct board permission; otherwise default to VIEWER via workspace access
  const boards = links.map((link) => {
    const b = link.board;
    let boardRole = 'VIEWER';
    if (b.ownerId === userId) {
      boardRole = 'OWNER';
    } else if (b.members.length > 0) {
      boardRole = b.members[0].role;
    }

    return {
      id: b.id,
      title: b.title,
      description: b.description,
      ownerId: b.ownerId,
      owner: b.owner,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
      addedAt: link.createdAt,
      role: boardRole,
      accessSource: b.ownerId === userId || b.members.length > 0 ? 'direct' : 'workspace',
    };
  });

  return {
    ...workspace,
    role,
    boardCount: boards.length,
    memberCount,
    boards,
  };
}

async function updateWorkspace(workspaceId, userId, patch) {
  await getWorkspaceAccess(workspaceId, userId, ['OWNER']);

  const updated = await prisma.workspace.update({
    where: { id: workspaceId },
    data: patch,
    select: {
      id: true,
      name: true,
      description: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
      creator: { select: BOARD_OWNER_SELECT },
      _count: {
        select: {
          boards: { where: { board: { deletedAt: null } } },
          access: true,
        },
      },
    },
  });

  return serializeWorkspaceSummary(updated, 'OWNER');
}

async function deleteWorkspace(workspaceId, userId) {
  await getWorkspaceAccess(workspaceId, userId, ['OWNER']);

  // Soft-delete workspace only; boards remain intact
  await prisma.workspace.update({
    where: { id: workspaceId },
    data: { deletedAt: new Date() },
  });
}

async function addBoardToWorkspace(workspaceId, userId, boardId) {
  await getWorkspaceAccess(workspaceId, userId, WORKSPACE_BOARD_WRITE_ROLES);
  const { board, role: boardRole } = await getBoardAccess(boardId, userId);

  const existing = await prisma.workspaceBoard.findUnique({
    where: {
      workspaceId_boardId: { workspaceId, boardId },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('This board is already in the workspace', 409, 'BOARD_ALREADY_IN_WORKSPACE');
  }

  const link = await prisma.workspaceBoard.create({
    data: {
      workspaceId,
      boardId,
      addedBy: userId,
    },
    select: { createdAt: true },
  });

  return {
    ...board,
    addedAt: link.createdAt,
    role: boardRole,
    accessSource: 'direct',
  };
}

async function removeBoardFromWorkspace(workspaceId, userId, boardId) {
  await getWorkspaceAccess(workspaceId, userId, WORKSPACE_BOARD_WRITE_ROLES);
  validateBoardId(boardId);

  const deleted = await prisma.workspaceBoard.deleteMany({
    where: { workspaceId, boardId },
  });

  if (deleted.count === 0) {
    throw new AppError('Board is not in this workspace', 404, 'WORKSPACE_BOARD_NOT_FOUND');
  }
}

async function listWorkspaceAccess(workspaceId, userId) {
  await getWorkspaceAccess(workspaceId, userId);

  return prisma.workspaceAccess.findMany({
    where: { workspaceId },
    select: {
      id: true,
      userId: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });
}

async function searchShareableUsers(workspaceId, userId, query) {
  await getWorkspaceAccess(workspaceId, userId, ['OWNER']);

  const q = typeof query === 'string' ? query.trim() : '';
  const existing = await prisma.workspaceAccess.findMany({
    where: { workspaceId },
    select: { userId: true },
  });
  const excludeIds = existing.map((row) => row.userId);

  return prisma.user.findMany({
    where: {
      id: { notIn: excludeIds },
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: BOARD_OWNER_SELECT,
    orderBy: { name: 'asc' },
    take: 15,
  });
}

async function addWorkspaceAccess(workspaceId, actorUserId, { userId: targetUserId, role }) {
  await getWorkspaceAccess(workspaceId, actorUserId, ['OWNER']);

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: BOARD_OWNER_SELECT,
  });
  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const existing = await prisma.workspaceAccess.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId: targetUserId },
    },
    select: { id: true, role: true },
  });

  if (existing) {
    throw new AppError('User already has access to this workspace', 409, 'ALREADY_MEMBER');
  }

  return prisma.workspaceAccess.create({
    data: {
      workspaceId,
      userId: targetUserId,
      role,
      grantedBy: actorUserId,
    },
    select: {
      id: true,
      userId: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
  });
}

async function updateWorkspaceAccessRole(workspaceId, actorUserId, targetUserId, role) {
  await getWorkspaceAccess(workspaceId, actorUserId, ['OWNER']);
  validateUserId(targetUserId, 'member user ID');

  const existing = await prisma.workspaceAccess.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    select: { id: true, role: true },
  });

  if (!existing) {
    throw new AppError('Member not found in this workspace', 404, 'MEMBER_NOT_FOUND');
  }

  if (existing.role === 'OWNER') {
    const ownerCount = await prisma.workspaceAccess.count({
      where: { workspaceId, role: 'OWNER' },
    });
    if (ownerCount <= 1) {
      throw new AppError('Cannot change role of the only workspace owner', 409, 'LAST_OWNER');
    }
  }

  return prisma.workspaceAccess.update({
    where: { id: existing.id },
    data: { role },
    select: {
      id: true,
      userId: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
  });
}

async function removeWorkspaceAccess(workspaceId, actorUserId, targetUserId) {
  await getWorkspaceAccess(workspaceId, actorUserId, ['OWNER']);
  validateUserId(targetUserId, 'member user ID');

  const existing = await prisma.workspaceAccess.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    select: { id: true, role: true },
  });

  if (!existing) {
    throw new AppError('Member not found in this workspace', 404, 'MEMBER_NOT_FOUND');
  }

  if (existing.role === 'OWNER') {
    const ownerCount = await prisma.workspaceAccess.count({
      where: { workspaceId, role: 'OWNER' },
    });
    if (ownerCount <= 1) {
      throw new AppError('Cannot remove the only workspace owner', 409, 'LAST_OWNER');
    }
  }

  await prisma.workspaceAccess.delete({ where: { id: existing.id } });
}

module.exports = {
  createWorkspace,
  listWorkspaces,
  getWorkspaceById,
  updateWorkspace,
  deleteWorkspace,
  addBoardToWorkspace,
  removeBoardFromWorkspace,
  listWorkspaceAccess,
  searchShareableUsers,
  addWorkspaceAccess,
  updateWorkspaceAccessRole,
  removeWorkspaceAccess,
};
