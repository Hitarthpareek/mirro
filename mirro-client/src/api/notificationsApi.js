import { apiRequest, authApi, getAccessToken } from './authApi';

const DEFAULT_API_URL = import.meta.env.DEV ? 'http://localhost:3000/api' : '/api';
const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

export const notificationsApi = {
  list: ({ limit = 30, unreadOnly = false } = {}) => {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (unreadOnly) params.set('unreadOnly', 'true');
    return apiRequest(`/notifications?${params.toString()}`);
  },

  getUnreadCount: () =>
    apiRequest('/notifications/unread-count'),

  markRead: (notificationId) =>
    apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH' }),

  markAllRead: () =>
    apiRequest('/notifications/read-all', { method: 'POST' }),
};

/**
 * Opens an authenticated SSE stream using fetch() so Bearer JWTs never appear in URLs.
 * Returns a stop() function that aborts the connection and cancels reconnects.
 */
export function connectNotificationStream({ onEvent, onStatus }) {
  let stopped = false;
  let controller = null;
  let retryTimer = null;
  let attempt = 0;

  async function open() {
    if (stopped) return;

    let token = getAccessToken();
    if (!token) {
      const refreshed = await authApi.refresh();
      token = refreshed?.accessToken || null;
    }

    if (!token || stopped) {
      onStatus?.(false);
      return;
    }

    controller = new AbortController();

    try {
      const res = await fetch(`${API_URL}/notifications/stream`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      });

      if (res.status === 401 && attempt === 0) {
        attempt += 1;
        const refreshed = await authApi.refresh();
        if (refreshed?.accessToken && !stopped) {
          open();
          return;
        }
      }

      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }

      attempt = 0;
      onStatus?.(true);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          let eventName = 'message';
          const dataLines = [];

          for (const line of lines) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length > 0) {
            try {
              const payload = JSON.parse(dataLines.join('\n'));
              onEvent?.(eventName, payload);
            } catch {
              // Ignore malformed SSE JSON payload
            }
          }
        }
      }
    } catch (err) {
      if (stopped || err?.name === 'AbortError') return;
    }

    onStatus?.(false);
    if (!stopped) {
      const delayMs = Math.min(15000, 2000 * 2 ** attempt);
      attempt += 1;
      retryTimer = setTimeout(open, delayMs);
    }
  }

  open();

  return () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
    onStatus?.(false);
  };
}
