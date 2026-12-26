const { AppError } = require('../../../shared/utils/appError');
const { isValidUuid } = require('../../auth/utils/validation.util');

const SHAREABLE_WORKSPACE_ROLES = ['EDITOR', 'VIEWER'];

function validateWorkspaceId(workspaceId) {
  if (!isValidUuid(workspaceId)) {
    throw new AppError('Invalid workspace ID', 400, 'INVALID_ID');
  }
}

function validateUserId(userId, label = 'user ID') {
  if (!isValidUuid(userId)) {
    throw new AppError(`Invalid ${label}`, 400, 'INVALID_ID');
  }
}

function validateCreateWorkspaceInput(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    throw new AppError('Workspace name must be between 1 and 120 characters', 400, 'VALIDATION_ERROR');
  }

  let description = null;
  if (typeof body.description === 'string') {
    const trimmed = body.description.trim();
    if (trimmed.length > 500) {
      throw new AppError('Description must be 500 characters or fewer', 400, 'VALIDATION_ERROR');
    }
    description = trimmed || null;
  }

  return { name, description };
}

function validateUpdateWorkspaceInput(body = {}) {
  const patch = {};

  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120) {
      throw new AppError('Workspace name must be between 1 and 120 characters', 400, 'VALIDATION_ERROR');
    }
    patch.name = name;
  }

  if (body.description !== undefined) {
    if (body.description === null) {
      patch.description = null;
    } else if (typeof body.description === 'string') {
      const trimmed = body.description.trim();
      if (trimmed.length > 500) {
        throw new AppError('Description must be 500 characters or fewer', 400, 'VALIDATION_ERROR');
      }
      patch.description = trimmed || null;
    } else {
      throw new AppError('Description must be a string', 400, 'VALIDATION_ERROR');
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'VALIDATION_ERROR');
  }

  return patch;
}

function validateAddWorkspaceBoardInput(body = {}) {
  const boardId = typeof body.boardId === 'string' ? body.boardId.trim() : '';
  if (!isValidUuid(boardId)) {
    throw new AppError('Invalid board ID', 400, 'INVALID_ID');
  }
  return { boardId };
}

function validateWorkspaceRole(rawRole) {
  const role = typeof rawRole === 'string' ? rawRole.trim().toUpperCase() : '';
  if (!SHAREABLE_WORKSPACE_ROLES.includes(role)) {
    throw new AppError(
      `role must be one of: ${SHAREABLE_WORKSPACE_ROLES.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }
  return role;
}

function validateAddWorkspaceAccessInput(body = {}) {
  const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
  if (!isValidUuid(userId)) {
    throw new AppError('Invalid user ID', 400, 'INVALID_ID');
  }
  const role = validateWorkspaceRole(body.role || 'VIEWER');
  return { userId, role };
}

module.exports = {
  SHAREABLE_WORKSPACE_ROLES,
  validateWorkspaceId,
  validateUserId,
  validateCreateWorkspaceInput,
  validateUpdateWorkspaceInput,
  validateAddWorkspaceBoardInput,
  validateWorkspaceRole,
  validateAddWorkspaceAccessInput,
};
