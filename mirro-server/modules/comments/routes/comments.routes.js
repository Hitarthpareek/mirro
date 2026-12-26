const express = require('express');
const commentsController = require('../controllers/comments.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.get('/:boardId/comments', commentsController.listThreads);
router.post('/:boardId/comments', commentsController.createComment);
router.patch('/:boardId/comments/:commentId/resolve', commentsController.resolveThread);
router.delete('/:boardId/comments/:commentId', commentsController.deleteComment);

module.exports = router;
