const { AppError } = require('../../../shared/utils/appError');
const { isValidUuid } = require('../../auth/utils/validation.util');

const ALLOWED_MEMBER_ROLES = ['EDITOR', 'COMMENTER', 'VIEWER'];

function validateBoardId(boardId) {
  if (!isValidUuid(boardId)) {
    throw new AppError('Invalid board ID', 400, 'INVALID_ID');
  }
}

function validateUserId(userId, label = 'userId') {
  if (!isValidUuid(userId)) {
    throw new AppError(`Invalid ${label}`, 400, 'INVALID_ID');
  }
}

function validateCreateBoardInput(body = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 180) {
    throw new AppError('Board title must be between 1 and 180 characters', 400, 'VALIDATION_ERROR');
  }

  let description = null;
  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string') {
      throw new AppError('Description must be a string', 400, 'VALIDATION_ERROR');
    }
    const trimmed = body.description.trim();
    description = trimmed || null;
  }

  return { title, description };
}

function validateUpdateBoardInput(body = {}) {
  const data = {};

  if (body.title !== undefined) {
    if (typeof body.title !== 'string') {
      throw new AppError('Board title must be a string', 400, 'VALIDATION_ERROR');
    }
    const title = body.title.trim();
    if (!title || title.length > 180) {
      throw new AppError('Board title must be between 1 and 180 characters', 400, 'VALIDATION_ERROR');
    }
    data.title = title;
  }

  if (body.description !== undefined) {
    if (body.description === null || body.description === '') {
      data.description = null;
    } else if (typeof body.description === 'string') {
      data.description = body.description.trim() || null;
    } else {
      throw new AppError('Description must be a string or null', 400, 'VALIDATION_ERROR');
    }
  }

  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one field to update (title, description)', 400, 'VALIDATION_ERROR');
  }

  return data;
}

function validateMemberRole(role) {
  if (typeof role !== 'string' || !ALLOWED_MEMBER_ROLES.includes(role.toUpperCase())) {
    throw new AppError(
      `Role must be one of: ${ALLOWED_MEMBER_ROLES.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return role.toUpperCase();
}

function validateAddMemberInput(body = {}) {
  validateUserId(body.userId, 'userId');
  const role = validateMemberRole(body.role);
  return { userId: body.userId, role };
}

function validateVersionId(versionId) {
  if (!isValidUuid(versionId)) {
    throw new AppError('Invalid version ID', 400, 'INVALID_ID');
  }
}

function validateCreateVersionInput(body = {}) {
  let name = null;
  if (body.name !== undefined && body.name !== null) {
    if (typeof body.name !== 'string') {
      throw new AppError('Version name must be a string', 400, 'VALIDATION_ERROR');
    }
    const trimmed = body.name.trim();
    if (trimmed.length > 120) {
      throw new AppError('Version name must be at most 120 characters', 400, 'VALIDATION_ERROR');
    }
    name = trimmed || null;
  }
  return { name };
}

module.exports = {
  ALLOWED_MEMBER_ROLES,
  validateBoardId,
  validateUserId,
  validateVersionId,
  validateCreateBoardInput,
  validateUpdateBoardInput,
  validateMemberRole,
  validateAddMemberInput,
  validateCreateVersionInput,
};
