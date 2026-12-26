const DEFAULT_API_URL = import.meta.env.DEV ? 'http://localhost:3000/api' : '/api';
const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

let accessToken = null;
let refreshPromise = null;
let onTokensRefreshed = null;
let onAuthFailed = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function configureAuthCallbacks({ onRefresh, onFail }) {
  onTokensRefreshed = onRefresh;
  onAuthFailed = onFail;
}

async function parseResponse(res) {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error?.message || data?.message || 'Something went wrong';
    const error = new Error(message);
    error.status = res.status;
    error.code = data?.error?.code;
    throw error;
  }
  return data;
}

async function tryRefreshToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const json = await res.json();
        const data = json?.data;
        if (!data?.accessToken) return null;
        setAccessToken(data.accessToken);
        onTokensRefreshed?.(data);
        return data;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiRequest(path, { method = 'GET', body, auth = true, retry = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 401 && auth && retry) {
    const refreshed = await tryRefreshToken();
    if (refreshed?.accessToken) {
      return apiRequest(path, { method, body, auth, retry: false });
    }
    setAccessToken(null);
    onAuthFailed?.();
  }

  return parseResponse(res);
}

export const authApi = {
  register: (payload) =>
    apiRequest('/auth/register', { method: 'POST', body: payload, auth: false, retry: false }),

  login: (payload) =>
    apiRequest('/auth/login', { method: 'POST', body: payload, auth: false, retry: false }),

  refresh: () => tryRefreshToken(),

  logout: () =>
    apiRequest('/auth/logout', { method: 'POST', auth: true, retry: false }),

  logoutAll: () =>
    apiRequest('/auth/logout-all', { method: 'POST' }),

  getMe: () =>
    apiRequest('/auth/me'),

  updateMe: (payload) =>
    apiRequest('/auth/me', { method: 'PATCH', body: payload }),

  listSessions: () =>
    apiRequest('/auth/sessions'),

  revokeSession: (sessionId) =>
    apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),

  changePassword: (payload) =>
    apiRequest('/auth/change-password', { method: 'POST', body: payload }),

  forgotPassword: (payload) =>
    apiRequest('/auth/forgot-password', { method: 'POST', body: payload, auth: false, retry: false }),

  verifyResetToken: (token) =>
    apiRequest('/auth/verify-reset-token', { method: 'POST', body: { token }, auth: false, retry: false }),

  resetPassword: (payload) =>
    apiRequest('/auth/reset-password', { method: 'POST', body: payload, auth: false, retry: false }),
};
