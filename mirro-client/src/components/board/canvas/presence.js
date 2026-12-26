export const CURSOR_THROTTLE_MS = 67; // ~15 Hz

const CURSOR_PALETTE = [
  '#2563eb', // blue
  '#e11d48', // rose
  '#059669', // emerald
  '#d97706', // amber
  '#7c3aed', // violet
  '#0891b2', // cyan
  '#ea580c', // orange
  '#4f46e5', // indigo
];

export function cursorColorFor(seed) {
  const str = String(seed || 'user');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return CURSOR_PALETTE[hash % CURSOR_PALETTE.length];
}

/**
 * Trailing-edge throttle: invokes fn at most once per waitMs while guaranteeing
 * the final arguments are delivered after bursts stop.
 */
export function createThrottle(fn, waitMs) {
  let lastCall = 0;
  let timer = null;
  let pendingArgs = null;

  const throttled = (...args) => {
    const now = Date.now();
    const remaining = waitMs - (now - lastCall);

    if (remaining <= 0) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      lastCall = now;
      pendingArgs = null;
      fn(...args);
      return;
    }

    pendingArgs = args;
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        lastCall = Date.now();
        if (pendingArgs) {
          const toSend = pendingArgs;
          pendingArgs = null;
          fn(...toSend);
        }
      }, remaining);
    }
  };

  throttled.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingArgs = null;
  };

  return throttled;
}

export function getRemotePeers(awareness) {
  if (!awareness) return [];
  const localId = awareness.clientID;
  const peers = [];

  awareness.getStates().forEach((state, clientId) => {
    if (clientId === localId) return;
    if (!state || !state.user) return;

    peers.push({
      clientId,
      user: {
        id: state.user.id || String(clientId),
        name: state.user.name || 'Guest',
        avatarUrl: state.user.avatarUrl || null,
        color: state.user.color || cursorColorFor(state.user.id || state.user.name),
      },
      cursor:
        state.cursor && typeof state.cursor.x === 'number' && typeof state.cursor.y === 'number'
          ? { x: state.cursor.x, y: state.cursor.y }
          : null,
      selectedIds: Array.isArray(state.selectedIds) ? state.selectedIds : [],
    });
  });

  return peers;
}
