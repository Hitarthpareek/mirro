const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { PUBLIC_USER_SELECT } = require('../middleware/auth.middleware');
const { hashPassword, verifyPassword } = require('../utils/password.util');
const {
  hashToken,
  signAccessToken,
  generateRefreshToken,
} = require('../utils/token.util');
const { isValidUuid } = require('../utils/validation.util');
const { sendWelcomeEmail } = require('./email.service');

async function createSessionWithTokens(tx, user) {
  const { rawToken, tokenHash, expiresAt } = generateRefreshToken();

  const session = await tx.session.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
      lastUsedAt: new Date(),
    },
    select: {
      id: true,
      expiresAt: true,
    },
  });

  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    sessionId: session.id,
  });

  return {
    accessToken,
    refreshToken: rawToken,
    refreshTokenExpiresAt: session.expiresAt,
    sessionId: session.id,
  };
}

async function register({ name, email, password }) {
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name, email, passwordHash },
      select: PUBLIC_USER_SELECT,
    });

    const tokens = await createSessionWithTokens(tx, user);
    return { user, ...tokens };
  });

  // Fire-and-forget welcome email so registration does not fail if SMTP is temporarily down
  sendWelcomeEmail({ to: result.user.email, name: result.user.name });

  return result;
}

async function login({ email, password }) {
  const userWithHash = await prisma.user.findUnique({
    where: { email },
    select: {
      ...PUBLIC_USER_SELECT,
      passwordHash: true,
    },
  });

  if (!userWithHash) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await verifyPassword(password, userWithHash.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const { passwordHash: _ignored, ...user } = userWithHash;
  const tokens = await createSessionWithTokens(prisma, user);

  return { user, ...tokens };
}

async function refreshSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', 401, 'REFRESH_TOKEN_REQUIRED');
  }

  const tokenHash = hashToken(rawRefreshToken);

  const existing = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      revokedAt: true,
      user: { select: PUBLIC_USER_SELECT },
    },
  });

  if (!existing) {
    throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }
  if (existing.revokedAt) {
    throw new AppError('Refresh token has been revoked', 401, 'REFRESH_TOKEN_REVOKED');
  }
  if (existing.expiresAt <= new Date()) {
    throw new AppError('Refresh token has expired', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  // Rotate refresh token atomically: revoke the old session row and create a new one
  const rotated = await prisma.$transaction(async (tx) => {
    await tx.session.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });

    const tokens = await createSessionWithTokens(tx, existing.user);
    return { user: existing.user, ...tokens };
  });

  return rotated;
}

async function logout({ rawRefreshToken, sessionId }) {
  const now = new Date();

  if (sessionId && isValidUuid(sessionId)) {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now },
    });
    return;
  }

  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    await prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}

async function logoutAll(userId) {
  const result = await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { revokedCount: result.count };
}

async function getProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: PUBLIC_USER_SELECT,
  });

  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  return user;
}

async function updateProfile(userId, data) {
  return prisma.user.update({
    where: { id: userId },
    data,
    select: PUBLIC_USER_SELECT,
  });
}

async function listSessions(userId, currentSessionId) {
  const sessions = await prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  return sessions.map((session) => ({
    ...session,
    isCurrent: session.id === currentSessionId,
  }));
}

async function revokeSession(userId, targetSessionId) {
  if (!isValidUuid(targetSessionId)) {
    throw new AppError('Invalid session ID', 400, 'INVALID_ID');
  }

  const session = await prisma.session.findFirst({
    where: { id: targetSessionId, userId },
    select: { id: true, revokedAt: true },
  });

  if (!session) {
    throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
  }

  if (!session.revokedAt) {
    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
  }
}

module.exports = {
  register,
  login,
  refreshSession,
  logout,
  logoutAll,
  getProfile,
  updateProfile,
  listSessions,
  revokeSession,
};
