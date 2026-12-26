const authService = require('../services/auth.service');
const {
  extractBearerToken,
  extractRefreshToken,
  verifyAccessToken,
  setRefreshCookie,
  clearRefreshCookie,
} = require('../utils/token.util');
const {
  validateRegisterInput,
  validateLoginInput,
  validateUpdateProfileInput,
} = require('../utils/validation.util');

async function register(req, res) {
  const input = validateRegisterInput(req.body);
  const result = await authService.register(input);

  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);

  res.status(201).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

async function login(req, res) {
  const input = validateLoginInput(req.body);
  const result = await authService.login(input);

  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

async function refresh(req, res) {
  const rawRefreshToken = extractRefreshToken(req);
  const result = await authService.refreshSession(rawRefreshToken);

  setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);

  res.status(200).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

async function logout(req, res) {
  const rawRefreshToken = extractRefreshToken(req);
  let sessionId = null;

  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    try {
      const payload = verifyAccessToken(bearerToken);
      sessionId = payload.sid;
    } catch {
      // Fall back to revoking via refresh token cookie/body
    }
  }

  await authService.logout({ rawRefreshToken, sessionId });
  clearRefreshCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
}

async function logoutAll(req, res) {
  const result = await authService.logoutAll(req.auth.userId);
  clearRefreshCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out from all devices successfully',
    data: result,
  });
}

async function getMe(req, res) {
  const user = await authService.getProfile(req.auth.userId);

  res.status(200).json({
    success: true,
    data: { user },
  });
}

async function updateMe(req, res) {
  const data = validateUpdateProfileInput(req.body);
  const user = await authService.updateProfile(req.auth.userId, data);

  res.status(200).json({
    success: true,
    data: { user },
  });
}

async function listSessions(req, res) {
  const sessions = await authService.listSessions(req.auth.userId, req.auth.sessionId);

  res.status(200).json({
    success: true,
    data: { sessions },
  });
}

async function revokeSession(req, res) {
  const { sessionId } = req.params;
  await authService.revokeSession(req.auth.userId, sessionId);

  if (sessionId === req.auth.sessionId) {
    clearRefreshCookie(res);
  }

  res.status(200).json({
    success: true,
    message: 'Session revoked successfully',
  });
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  getMe,
  updateMe,
  listSessions,
  revokeSession,
};
