const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { hashPassword, verifyPassword } = require('../utils/password.util');
const {
  signResetToken,
  decodeResetTokenUnsafe,
  verifyResetToken,
} = require('../utils/token.util');
const {
  isSmtpConfigured,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
} = require('./email.service');

const FORGOT_PASSWORD_MESSAGE =
  'If an account exists with that email, a password reset link has been sent.';

async function changePassword({ userId, currentSessionId, currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, passwordHash: true },
  });

  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const isMatch = await verifyPassword(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
  }

  const newPasswordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    }),
    // Revoke all other active sessions for security, keeping the current one alive
    prisma.session.updateMany({
      where: {
        userId: user.id,
        id: { not: currentSessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    }),
  ]);

  sendPasswordChangedEmail({ to: user.email, name: user.name });
}

async function forgotPassword({ email }) {
  if (!isSmtpConfigured()) {
    throw new AppError(
      'SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, and SMTP_PASSWORD in .env',
      500,
      'SMTP_NOT_CONFIGURED'
    );
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, passwordHash: true },
  });

  if (!user) {
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  const resetToken = signResetToken({
    userId: user.id,
    email: user.email,
    passwordHash: user.passwordHash,
  });

  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const resetUrl = `${clientUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });
  } catch (err) {
    console.error('[PasswordService] Failed to send reset email:', err.message);
    throw new AppError('Failed to send password reset email', 502, 'EMAIL_SEND_FAILED');
  }

  return { message: FORGOT_PASSWORD_MESSAGE };
}

async function loadUserAndVerifyResetToken(token) {
  const decoded = decodeResetTokenUnsafe(token);

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: { id: true, name: true, email: true, passwordHash: true },
  });

  if (!user) {
    throw new AppError('Invalid or expired password reset token', 400, 'INVALID_RESET_TOKEN');
  }

  verifyResetToken(token, user.passwordHash);
  return user;
}

async function verifyResetTokenStatus(token) {
  if (!token || typeof token !== 'string') {
    throw new AppError('Reset token is required', 400, 'VALIDATION_ERROR');
  }

  const user = await loadUserAndVerifyResetToken(token.trim());
  return { valid: true, email: user.email };
}

async function resetPassword({ token, newPassword }) {
  const user = await loadUserAndVerifyResetToken(token);
  const newPasswordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    }),
    // Revoke every session after password reset so stolen sessions cannot stay logged in
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  sendPasswordChangedEmail({ to: user.email, name: user.name });
}

module.exports = {
  changePassword,
  forgotPassword,
  verifyResetTokenStatus,
  resetPassword,
};
