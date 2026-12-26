const express = require('express');
const boardsController = require('../controllers/boards.controller');
const versionsController = require('../controllers/versions.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const router = express.Router();

// Every board endpoint requires authentication
router.use(requireAuth);

// Board CRUD
router.post('/', boardsController.createBoard);
router.get('/', boardsController.listBoards);
router.get('/:boardId', boardsController.getBoardById);
router.patch('/:boardId', boardsController.updateBoard);
router.delete('/:boardId', boardsController.deleteBoard);

// Board sharing / members (keep /search before /:memberUserId)
router.get('/:boardId/members/search', boardsController.searchShareableUsers);
router.get('/:boardId/members', boardsController.listBoardMembers);
router.post('/:boardId/members', boardsController.addBoardMember);
router.patch('/:boardId/members/:memberUserId', boardsController.updateBoardMemberRole);
router.delete('/:boardId/members/:memberUserId', boardsController.removeBoardMember);

// Version history (save, list, restore)
router.get('/:boardId/versions', versionsController.listVersions);
router.post('/:boardId/versions', versionsController.saveVersion);
router.post('/:boardId/versions/:versionId/restore', versionsController.restoreVersion);

module.exports = router;
