const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { extractBearerToken, verifyAccessToken } = require('../utils/token.util');

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
};

async function loadActiveSession(token) {
  const payload = verifyAccessToken(token);

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      user: { select: PUBLIC_USER_SELECT },
    },
  });

  if (!session || session.userId !== payload.sub) {
    throw new AppError('Session not found or invalid', 401, 'INVALID_SESSION');
  }
  if (session.revokedAt) {
    throw new AppError('Session has been revoked', 401, 'SESSION_REVOKED');
  }
  if (session.expiresAt <= new Date()) {
    throw new AppError('Session has expired', 401, 'SESSION_EXPIRED');
  }

  return session;
}

async function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new AppError('Authorization header with Bearer token is required', 401, 'UNAUTHORIZED'));
  }

  const session = await loadActiveSession(token);
  req.user = session.user;
  req.auth = {
    userId: session.userId,
    sessionId: session.id,
  };

  return next();
}

async function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    const session = await loadActiveSession(token);
    req.user = session.user;
    req.auth = {
      userId: session.userId,
      sessionId: session.id,
    };
  } catch {
    // Ignore invalid/expired tokens for optional auth routes
  }

  return next();
}

module.exports = {
  PUBLIC_USER_SELECT,
  loadActiveSession,
  requireAuth,
  optionalAuth,
};
