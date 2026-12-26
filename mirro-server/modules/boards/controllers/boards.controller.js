const boardsService = require('../services/boards.service');
const {
  validateUserId,
  validateCreateBoardInput,
  validateUpdateBoardInput,
  validateMemberRole,
  validateAddMemberInput,
} = require('../utils/validation.util');

async function createBoard(req, res) {
  const input = validateCreateBoardInput(req.body);
  const board = await boardsService.createBoard(req.auth.userId, input);

  res.status(201).json({
    success: true,
    data: { board },
  });
}

async function listBoards(req, res) {
  const data = await boardsService.listBoards(req.auth.userId);

  res.status(200).json({
    success: true,
    data,
  });
}

async function getBoardById(req, res) {
  const board = await boardsService.getBoardById(req.params.boardId, req.auth.userId);

  res.status(200).json({
    success: true,
    data: { board },
  });
}

async function updateBoard(req, res) {
  const data = validateUpdateBoardInput(req.body);
  const board = await boardsService.updateBoard(req.params.boardId, req.auth.userId, data);

  res.status(200).json({
    success: true,
    data: { board },
  });
}

async function deleteBoard(req, res) {
  await boardsService.deleteBoard(req.params.boardId, req.auth.userId);

  res.status(200).json({
    success: true,
    message: 'Board deleted successfully',
  });
}

async function listBoardMembers(req, res) {
  const data = await boardsService.listBoardMembers(req.params.boardId, req.auth.userId);

  res.status(200).json({
    success: true,
    data,
  });
}

async function searchShareableUsers(req, res) {
  const users = await boardsService.searchShareableUsers(
    req.params.boardId,
    req.auth.userId,
    req.query.q
  );

  res.status(200).json({
    success: true,
    data: { users },
  });
}

async function addBoardMember(req, res) {
  const input = validateAddMemberInput(req.body);
  const member = await boardsService.addBoardMember(req.params.boardId, req.auth.userId, input);

  res.status(201).json({
    success: true,
    data: { member },
  });
}

async function updateBoardMemberRole(req, res) {
  validateUserId(req.params.memberUserId, 'memberUserId');
  const role = validateMemberRole(req.body?.role);
  const member = await boardsService.updateBoardMemberRole(
    req.params.boardId,
    req.auth.userId,
    req.params.memberUserId,
    role
  );

  res.status(200).json({
    success: true,
    data: { member },
  });
}

async function removeBoardMember(req, res) {
  validateUserId(req.params.memberUserId, 'memberUserId');
  await boardsService.removeBoardMember(
    req.params.boardId,
    req.auth.userId,
    req.params.memberUserId
  );

  res.status(200).json({
    success: true,
    message: 'Member removed from board',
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
