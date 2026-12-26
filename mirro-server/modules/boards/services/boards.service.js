const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { BOARD_OWNER_SELECT, getBoardAccess } = require('../utils/boardAccess.util');

async function createBoard(userId, { title, description }) {
  const board = await prisma.board.create({
    data: {
      ownerId: userId,
      title,
      description,
    },
    select: {
      id: true,
      ownerId: true,
      title: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: BOARD_OWNER_SELECT },
    },
  });

  return { ...board, role: 'OWNER' };
}

async function listBoards(userId) {
  const [ownedRows, sharedRows] = await Promise.all([
    prisma.board.findMany({
      where: { ownerId: userId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        title: true,
        description: true,
        createdAt: true,
        updatedAt: true,
        owner: { select: BOARD_OWNER_SELECT },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.boardMember.findMany({
      where: {
        userId,
        board: { deletedAt: null },
      },
      select: {
        role: true,
        createdAt: true,
        board: {
          select: {
            id: true,
            ownerId: true,
            title: true,
            description: true,
            createdAt: true,
            updatedAt: true,
            owner: { select: BOARD_OWNER_SELECT },
          },
        },
      },
      orderBy: { board: { updatedAt: 'desc' } },
    }),
  ]);

  const owned = ownedRows.map((board) => ({ ...board, role: 'OWNER' }));
  const shared = sharedRows.map((row) => ({
    ...row.board,
    role: row.role,
    sharedAt: row.createdAt,
  }));

  return { owned, shared };
}

async function getBoardById(boardId, userId) {
  const { board, role } = await getBoardAccess(boardId, userId);
  return { ...board, role };
}

async function updateBoard(boardId, userId, data) {
  // Only OWNER is allowed to rename or edit board metadata
  await getBoardAccess(boardId, userId, ['OWNER']);

  const updated = await prisma.board.update({
    where: { id: boardId },
    data,
    select: {
      id: true,
      ownerId: true,
      title: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: BOARD_OWNER_SELECT },
    },
  });

  return { ...updated, role: 'OWNER' };
}

async function deleteBoard(boardId, userId) {
  // Only OWNER can delete (soft delete via deletedAt)
  await getBoardAccess(boardId, userId, ['OWNER']);

  await prisma.board.update({
    where: { id: boardId },
    data: { deletedAt: new Date() },
  });
}

async function listBoardMembers(boardId, userId) {
  const { board } = await getBoardAccess(boardId, userId);

  const members = await prisma.boardMember.findMany({
    where: { boardId },
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
    orderBy: { createdAt: 'asc' },
  });

  return {
    owner: board.owner,
    members,
  };
}

async function searchShareableUsers(boardId, userId, query) {
  const { board } = await getBoardAccess(boardId, userId, ['OWNER']);

  const trimmed = String(query || '').trim();
  const existing = await prisma.boardMember.findMany({
    where: { boardId },
    select: { userId: true },
  });

  const excludedIds = [board.ownerId, ...existing.map((m) => m.userId)];

  const where = {
    id: { notIn: excludedIds },
    ...(trimmed
      ? {
          OR: [
            { name: { contains: trimmed, mode: 'insensitive' } },
            { email: { contains: trimmed, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  return prisma.user.findMany({
    where,
    select: BOARD_OWNER_SELECT,
    orderBy: { name: 'asc' },
    take: 10,
  });
}

async function addBoardMember(boardId, actorUserId, { userId: targetUserId, role }) {
  const { board } = await getBoardAccess(boardId, actorUserId, ['OWNER']);

  if (targetUserId === board.ownerId) {
    throw new AppError('The board owner already has full access', 400, 'CANNOT_SHARE_WITH_OWNER');
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: BOARD_OWNER_SELECT,
  });

  if (!targetUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const existing = await prisma.boardMember.findUnique({
    where: {
      boardId_userId: { boardId, userId: targetUserId },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('User already has access to this board', 409, 'MEMBER_ALREADY_EXISTS');
  }

  return prisma.boardMember.create({
    data: {
      boardId,
      userId: targetUserId,
      role,
      grantedBy: actorUserId,
    },
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
  });
}

async function updateBoardMemberRole(boardId, actorUserId, memberUserId, role) {
  await getBoardAccess(boardId, actorUserId, ['OWNER']);

  const existing = await prisma.boardMember.findUnique({
    where: {
      boardId_userId: { boardId, userId: memberUserId },
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('Member not found on this board', 404, 'MEMBER_NOT_FOUND');
  }

  return prisma.boardMember.update({
    where: { id: existing.id },
    data: { role },
    select: {
      id: true,
      role: true,
      createdAt: true,
      user: { select: BOARD_OWNER_SELECT },
    },
  });
}

async function removeBoardMember(boardId, actorUserId, memberUserId) {
  await getBoardAccess(boardId, actorUserId, ['OWNER']);

  const existing = await prisma.boardMember.findUnique({
    where: {
      boardId_userId: { boardId, userId: memberUserId },
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('Member not found on this board', 404, 'MEMBER_NOT_FOUND');
  }

  await prisma.boardMember.delete({
    where: { id: existing.id },
  });
}

module.exports = {
  createBoard,
  listBoards,
  getBoardById,
  updateBoard,
  deleteBoard,
  listBoardMembers,
  searchShareableUsers,
  addBoardMember,
  updateBoardMemberRole,
  removeBoardMember,
};
