const workspacesService = require('../services/workspaces.service');
const {
  validateCreateWorkspaceInput,
  validateUpdateWorkspaceInput,
  validateAddWorkspaceBoardInput,
  validateAddWorkspaceAccessInput,
  validateWorkspaceRole,
} = require('../utils/validation.util');

async function createWorkspace(req, res) {
  const input = validateCreateWorkspaceInput(req.body);
  const workspace = await workspacesService.createWorkspace(req.auth.userId, input);
  res.status(201).json({ success: true, data: { workspace } });
}

async function listWorkspaces(req, res) {
  const data = await workspacesService.listWorkspaces(req.auth.userId);
  res.status(200).json({ success: true, data });
}

async function getWorkspaceById(req, res) {
  const workspace = await workspacesService.getWorkspaceById(req.params.workspaceId, req.auth.userId);
  res.status(200).json({ success: true, data: { workspace } });
}

async function updateWorkspace(req, res) {
  const patch = validateUpdateWorkspaceInput(req.body);
  const workspace = await workspacesService.updateWorkspace(req.params.workspaceId, req.auth.userId, patch);
  res.status(200).json({ success: true, data: { workspace } });
}

async function deleteWorkspace(req, res) {
  await workspacesService.deleteWorkspace(req.params.workspaceId, req.auth.userId);
  res.status(200).json({ success: true, message: 'Workspace deleted' });
}

async function addBoardToWorkspace(req, res) {
  const { boardId } = validateAddWorkspaceBoardInput(req.body);
  const board = await workspacesService.addBoardToWorkspace(req.params.workspaceId, req.auth.userId, boardId);
  res.status(201).json({ success: true, data: { board } });
}

async function removeBoardFromWorkspace(req, res) {
  await workspacesService.removeBoardFromWorkspace(
    req.params.workspaceId,
    req.auth.userId,
    req.params.boardId
  );
  res.status(200).json({ success: true, message: 'Board removed from workspace' });
}

async function listWorkspaceAccess(req, res) {
  const members = await workspacesService.listWorkspaceAccess(req.params.workspaceId, req.auth.userId);
  res.status(200).json({ success: true, data: { members } });
}

async function searchShareableUsers(req, res) {
  const users = await workspacesService.searchShareableUsers(
    req.params.workspaceId,
    req.auth.userId,
    req.query.q
  );
  res.status(200).json({ success: true, data: { users } });
}

async function addWorkspaceAccess(req, res) {
  const input = validateAddWorkspaceAccessInput(req.body);
  const member = await workspacesService.addWorkspaceAccess(
    req.params.workspaceId,
    req.auth.userId,
    input
  );
  res.status(201).json({ success: true, data: { member } });
}

async function updateWorkspaceAccessRole(req, res) {
  const role = validateWorkspaceRole(req.body?.role);
  const member = await workspacesService.updateWorkspaceAccessRole(
    req.params.workspaceId,
    req.auth.userId,
    req.params.userId,
    role
  );
  res.status(200).json({ success: true, data: { member } });
}

async function removeWorkspaceAccess(req, res) {
  await workspacesService.removeWorkspaceAccess(
    req.params.workspaceId,
    req.auth.userId,
    req.params.userId
  );
  res.status(200).json({ success: true, message: 'Access removed' });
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
