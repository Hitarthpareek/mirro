const express = require('express');
const workspacesController = require('../controllers/workspaces.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

// Workspace CRUD
router.post('/', workspacesController.createWorkspace);
router.get('/', workspacesController.listWorkspaces);
router.get('/:workspaceId', workspacesController.getWorkspaceById);
router.patch('/:workspaceId', workspacesController.updateWorkspace);
router.delete('/:workspaceId', workspacesController.deleteWorkspace);

// Boards inside workspace
router.post('/:workspaceId/boards', workspacesController.addBoardToWorkspace);
router.delete('/:workspaceId/boards/:boardId', workspacesController.removeBoardFromWorkspace);

// Workspace access / sharing (keep /search before /:userId)
router.get('/:workspaceId/access/search', workspacesController.searchShareableUsers);
router.get('/:workspaceId/access', workspacesController.listWorkspaceAccess);
router.post('/:workspaceId/access', workspacesController.addWorkspaceAccess);
router.patch('/:workspaceId/access/:userId', workspacesController.updateWorkspaceAccessRole);
router.delete('/:workspaceId/access/:userId', workspacesController.removeWorkspaceAccess);

module.exports = router;
