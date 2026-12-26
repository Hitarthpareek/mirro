const commentsService = require('../services/comments.service');
const { validateCreateCommentInput, validateResolveInput } = require('../utils/validation.util');

async function listThreads(req, res) {
  const includeResolved = String(req.query.includeResolved).toLowerCase() === 'true';
  const objectId = typeof req.query.objectId === 'string' ? req.query.objectId.trim() || undefined : undefined;

  const threads = await commentsService.listThreads(req.params.boardId, req.auth.userId, {
    objectId,
    includeResolved,
  });

  res.status(200).json({
    success: true,
    data: { threads },
  });
}

async function createComment(req, res) {
  const input = validateCreateCommentInput(req.body);
  const comment = await commentsService.createComment(req.params.boardId, req.auth.userId, input);

  res.status(201).json({
    success: true,
    data: { comment },
  });
}

async function resolveThread(req, res) {
  const resolved = validateResolveInput(req.body);
  const comment = await commentsService.setThreadResolved(
    req.params.boardId,
    req.auth.userId,
    req.params.commentId,
    resolved
  );

  res.status(200).json({
    success: true,
    data: { comment },
  });
}

async function deleteComment(req, res) {
  await commentsService.deleteComment(req.params.boardId, req.auth.userId, req.params.commentId);

  res.status(200).json({
    success: true,
    message: 'Comment deleted successfully',
  });
}

module.exports = {
  listThreads,
  createComment,
  resolveThread,
  deleteComment,
};
