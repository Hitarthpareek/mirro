const { AppError } = require('../../../shared/utils/appError');
const { isValidUuid } = require('../../auth/utils/validation.util');

const MAX_CONTENT_LENGTH = 2000;

function validateCommentId(commentId) {
  if (!isValidUuid(commentId)) {
    throw new AppError('Invalid comment ID', 400, 'INVALID_ID');
  }
}

function validateCreateCommentInput(body = {}) {
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content || content.length > MAX_CONTENT_LENGTH) {
    throw new AppError(
      `Comment content must be between 1 and ${MAX_CONTENT_LENGTH} characters`,
      400,
      'VALIDATION_ERROR'
    );
  }

  let objectId = null;
  if (body.objectId !== undefined && body.objectId !== null && body.objectId !== '') {
    if (typeof body.objectId !== 'string' || body.objectId.length > 180) {
      throw new AppError('objectId must be a valid string', 400, 'VALIDATION_ERROR');
    }
    objectId = body.objectId.trim() || null;
  }

  let parentId = null;
  if (body.parentId !== undefined && body.parentId !== null && body.parentId !== '') {
    if (!isValidUuid(body.parentId)) {
      throw new AppError('parentId must be a valid UUID', 400, 'VALIDATION_ERROR');
    }
    parentId = body.parentId;
  }

  const mentionedUserIds = [];
  if (body.mentionedUserIds !== undefined) {
    if (!Array.isArray(body.mentionedUserIds)) {
      throw new AppError('mentionedUserIds must be an array of UUIDs', 400, 'VALIDATION_ERROR');
    }
    const seen = new Set();
    for (const id of body.mentionedUserIds) {
      if (!isValidUuid(id)) {
        throw new AppError('Each mentionedUserId must be a valid UUID', 400, 'VALIDATION_ERROR');
      }
      if (!seen.has(id)) {
        seen.add(id);
        mentionedUserIds.push(id);
      }
    }
  }

  return { content, objectId, parentId, mentionedUserIds };
}

function validateResolveInput(body = {}) {
  if (typeof body.resolved !== 'boolean') {
    throw new AppError('resolved must be a boolean', 400, 'VALIDATION_ERROR');
  }
  return body.resolved;
}

module.exports = {
  validateCommentId,
  validateCreateCommentInput,
  validateResolveInput,
};
