const { AppError } = require('../../../shared/utils/appError');
const { isValidUuid } = require('../../auth/utils/validation.util');

const ALLOWED_AI_JOB_TYPES = ['SUMMARIZE', 'CLUSTER_STICKIES', 'GENERATE_DIAGRAM', 'CRITIQUE'];

function validateJobId(jobId) {
  if (!isValidUuid(jobId)) {
    throw new AppError('Invalid AI job ID', 400, 'INVALID_ID');
  }
}

function validateCreateAiJobInput(body = {}) {
  const type = typeof body.type === 'string' ? body.type.trim().toUpperCase() : '';
  if (!ALLOWED_AI_JOB_TYPES.includes(type)) {
    throw new AppError(
      `type must be one of: ${ALLOWED_AI_JOB_TYPES.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }

  let prompt = '';
  if (type === 'GENERATE_DIAGRAM') {
    prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 1000) {
      throw new AppError('Diagram prompt must be between 1 and 1000 characters', 400, 'VALIDATION_ERROR');
    }
  } else if (typeof body.prompt === 'string') {
    prompt = body.prompt.trim().slice(0, 1000);
  }

  let viewportCenter = null;
  if (
    body.viewportCenter &&
    typeof body.viewportCenter.x === 'number' &&
    typeof body.viewportCenter.y === 'number' &&
    Number.isFinite(body.viewportCenter.x) &&
    Number.isFinite(body.viewportCenter.y)
  ) {
    viewportCenter = {
      x: Math.round(body.viewportCenter.x),
      y: Math.round(body.viewportCenter.y),
    };
  }

  return { type, prompt, viewportCenter };
}

function validateAppliedPayload(body = {}) {
  const createdObjectIds = Array.isArray(body.createdObjectIds)
    ? body.createdObjectIds.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 180)
    : [];

  const previousStates =
    body.previousStates && typeof body.previousStates === 'object' && !Array.isArray(body.previousStates)
      ? body.previousStates
      : {};

  return { createdObjectIds, previousStates };
}

module.exports = {
  ALLOWED_AI_JOB_TYPES,
  validateJobId,
  validateCreateAiJobInput,
  validateAppliedPayload,
};
