const passwordService = require('../services/password.service');
const {
  validateChangePasswordInput,
  validateForgotPasswordInput,
  validateResetPasswordInput,
} = require('../utils/validation.util');
const { clearRefreshCookie } = require('../utils/token.util');

async function changePassword(req, res) {
  const { currentPassword, newPassword } = validateChangePasswordInput(req.body);

  await passwordService.changePassword({
    userId: req.auth.userId,
    currentSessionId: req.auth.sessionId,
    currentPassword,
    newPassword,
  });

  res.status(200).json({
    success: true,
    message: 'Password changed successfully. Other sessions have been signed out.',
  });
}

async function forgotPassword(req, res) {
  const { email } = validateForgotPasswordInput(req.body);
  const result = await passwordService.forgotPassword({ email });

  res.status(200).json({
    success: true,
    message: result.message,
  });
}

async function verifyResetToken(req, res) {
  const token = req.body?.token;
  const result = await passwordService.verifyResetTokenStatus(token);

  res.status(200).json({
    success: true,
    data: result,
  });
}

async function resetPassword(req, res) {
  const { token, newPassword } = validateResetPasswordInput(req.body);

  await passwordService.resetPassword({ token, newPassword });
  clearRefreshCookie(res);

  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. Please log in with your new password.',
  });
}

module.exports = {
  changePassword,
  forgotPassword,
  verifyResetToken,
  resetPassword,
};
