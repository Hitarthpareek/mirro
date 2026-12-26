const { AppError } = require('../../../shared/utils/appError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && email.length <= 254;
}

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function validatePassword(password, fieldName = 'password') {
  if (typeof password !== 'string' || password.length < 8) {
    throw new AppError(`${fieldName} must be at least 8 characters long`, 400, 'VALIDATION_ERROR');
  }
  if (password.length > 128) {
    throw new AppError(`${fieldName} must be at most 128 characters long`, 400, 'VALIDATION_ERROR');
  }
}

function validateRegisterInput(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!name || name.length < 2 || name.length > 120) {
    throw new AppError('Name must be between 2 and 120 characters', 400, 'VALIDATION_ERROR');
  }
  if (!isValidEmail(email)) {
    throw new AppError('Please provide a valid email address', 400, 'VALIDATION_ERROR');
  }
  validatePassword(password);

  return { name, email, password };
}

function validateLoginInput(body = {}) {
  const email = normalizeEmail(body.email);
  const password = body.password;

  if (!isValidEmail(email) || typeof password !== 'string' || !password) {
    throw new AppError('Email and password are required', 400, 'VALIDATION_ERROR');
  }

  return { email, password };
}

function validateUpdateProfileInput(body = {}) {
  const data = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string') {
      throw new AppError('Name must be a string', 400, 'VALIDATION_ERROR');
    }
    const name = body.name.trim();
    if (name.length < 2 || name.length > 120) {
      throw new AppError('Name must be between 2 and 120 characters', 400, 'VALIDATION_ERROR');
    }
    data.name = name;
  }

  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl === null || body.avatarUrl === '') {
      data.avatarUrl = null;
    } else if (typeof body.avatarUrl === 'string' && isValidHttpUrl(body.avatarUrl.trim())) {
      data.avatarUrl = body.avatarUrl.trim();
    } else {
      throw new AppError('avatarUrl must be a valid http(s) URL or null', 400, 'VALIDATION_ERROR');
    }
  }

  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one field to update (name, avatarUrl)', 400, 'VALIDATION_ERROR');
  }

  return data;
}

function validateChangePasswordInput(body = {}) {
  const { currentPassword, newPassword } = body;

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new AppError('currentPassword is required', 400, 'VALIDATION_ERROR');
  }
  validatePassword(newPassword, 'newPassword');

  if (currentPassword === newPassword) {
    throw new AppError('New password must be different from current password', 400, 'VALIDATION_ERROR');
  }

  return { currentPassword, newPassword };
}

function validateForgotPasswordInput(body = {}) {
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    throw new AppError('Please provide a valid email address', 400, 'VALIDATION_ERROR');
  }
  return { email };
}

function validateResetPasswordInput(body = {}) {
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const { newPassword } = body;

  if (!token) {
    throw new AppError('Reset token is required', 400, 'VALIDATION_ERROR');
  }
  validatePassword(newPassword, 'newPassword');

  return { token, newPassword };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

module.exports = {
  normalizeEmail,
  isValidEmail,
  isValidUuid,
  validatePassword,
  validateRegisterInput,
  validateLoginInput,
  validateUpdateProfileInput,
  validateChangePasswordInput,
  validateForgotPasswordInput,
  validateResetPasswordInput,
  escapeHtml,
};
