const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { AppError } = require('../../../shared/utils/appError');

const REFRESH_COOKIE_NAME = 'refreshToken';
const ACCESS_TOKEN_EXPIRES_IN = () => process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const RESET_TOKEN_EXPIRES_IN = () => process.env.JWT_RESET_EXPIRES_IN || '15m';
const REFRESH_TOKEN_EXPIRES_DAYS = () => {
  const days = Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS);
  return Number.isFinite(days) && days > 0 ? days : 30;
};

function getAccessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new AppError('JWT_ACCESS_SECRET is not configured on the server', 500, 'CONFIG_ERROR');
  }
  return secret;
}

function getResetSecret(passwordHash) {
  const baseSecret = process.env.JWT_RESET_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!baseSecret) {
    throw new AppError('JWT_RESET_SECRET is not configured on the server', 500, 'CONFIG_ERROR');
  }
  // Binding the signing key to the current password hash makes reset tokens
  // automatically single-use: once the password changes, old links fail verification.
  return crypto
    .createHmac('sha256', baseSecret)
    .update(`password-reset:${passwordHash}`)
    .digest('hex');
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function signAccessToken({ userId, email, sessionId }) {
  return jwt.sign(
    {
      sub: userId,
      email,
      sid: sessionId,
      type: 'access',
    },
    getAccessSecret(),
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN() }
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, getAccessSecret());
  if (payload.type !== 'access' || !payload.sub || !payload.sid) {
    throw new AppError('Invalid access token', 401, 'INVALID_TOKEN');
  }
  return payload;
}

function generateRefreshToken() {
  const rawToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRES_DAYS() * 24 * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt };
}

function signResetToken({ userId, email, passwordHash }) {
  const secret = getResetSecret(passwordHash);
  return jwt.sign(
    {
      sub: userId,
      email,
      type: 'password_reset',
    },
    secret,
    { expiresIn: RESET_TOKEN_EXPIRES_IN() }
  );
}

function decodeResetTokenUnsafe(token) {
  const decoded = jwt.decode(token);
  if (!decoded || typeof decoded !== 'object' || decoded.type !== 'password_reset' || !decoded.sub) {
    throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
  }
  return decoded;
}

function verifyResetToken(token, passwordHash) {
  const secret = getResetSecret(passwordHash);
  try {
    const payload = jwt.verify(token, secret);
    if (payload.type !== 'password_reset' || !payload.sub) {
      throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
    }
    return payload;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
  }
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function getRefreshCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

function setRefreshCookie(res, rawToken, expiresAt) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, getRefreshCookieOptions(expiresAt));
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token.trim();
}

function extractRefreshToken(req) {
  if (req.body && typeof req.body.refreshToken === 'string' && req.body.refreshToken.trim()) {
    return req.body.refreshToken.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[REFRESH_COOKIE_NAME] || null;
}

module.exports = {
  REFRESH_COOKIE_NAME,
  hashToken,
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  signResetToken,
  decodeResetTokenUnsafe,
  verifyResetToken,
  parseCookies,
  setRefreshCookie,
  clearRefreshCookie,
  extractBearerToken,
  extractRefreshToken,
};
