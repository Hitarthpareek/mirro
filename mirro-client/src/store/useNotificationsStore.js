import { create } from 'zustand';
import { connectNotificationStream, notificationsApi } from '../api/notificationsApi';

let stopActiveStream = null;
let popupTimer = null;

export const useNotificationsStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isConnected: false,
  isLoading: false,
  activePopup: null,
  aiJobEvents: {},

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const json = await notificationsApi.list({ limit: 30 });
      set({
        notifications: json.data.notifications || [],
        unreadCount: json.data.unreadCount ?? 0,
      });
    } catch {
      // Ignore transient errors in bell dropdown
    } finally {
      set({ isLoading: false });
    }
  },

  startStream: () => {
    if (stopActiveStream) return;

    get().fetchNotifications();

    stopActiveStream = connectNotificationStream({
      onStatus: (isConnected) => set({ isConnected }),
      onEvent: (event, data) => {
        if (event === 'connected' && typeof data?.unreadCount === 'number') {
          set({ unreadCount: data.unreadCount });
        } else if (event === 'unread_count' && typeof data?.unreadCount === 'number') {
          set({ unreadCount: data.unreadCount });
        } else if (event === 'ai_job' && data?.job?.id) {
          set((state) => ({
            aiJobEvents: {
              ...state.aiJobEvents,
              [data.job.id]: data.job,
            },
          }));
        } else if (event === 'notification' && data?.notification) {
          const incoming = data.notification;
          set((state) => ({
            notifications: [
              incoming,
              ...state.notifications.filter((n) => n.id !== incoming.id),
            ].slice(0, 50),
            unreadCount:
              typeof data.unreadCount === 'number'
                ? data.unreadCount
                : state.unreadCount + 1,
            activePopup: incoming,
          }));

          if (popupTimer) clearTimeout(popupTimer);
          popupTimer = setTimeout(() => {
            set({ activePopup: null });
            popupTimer = null;
          }, 5000);
        }
      },
    });
  },

  stopStream: () => {
    if (popupTimer) {
      clearTimeout(popupTimer);
      popupTimer = null;
    }
    if (stopActiveStream) {
      stopActiveStream();
      stopActiveStream = null;
    }
    set({
      notifications: [],
      unreadCount: 0,
      isConnected: false,
      activePopup: null,
      aiJobEvents: {},
    });
  },

  markRead: async (notificationId) => {
    try {
      const json = await notificationsApi.markRead(notificationId);
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? json.data.notification : n
        ),
        unreadCount: json.data.unreadCount ?? state.unreadCount,
      }));
    } catch {
      // Keep UI responsive
    }
  },

  markAllRead: async () => {
    try {
      await notificationsApi.markAllRead();
      const now = new Date().toISOString();
      set((state) => ({
        notifications: state.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        unreadCount: 0,
      }));
    } catch {
      // Ignore errors
    }
  },

  dismissPopup: () => {
    if (popupTimer) {
      clearTimeout(popupTimer);
      popupTimer = null;
    }
    set({ activePopup: null });
  },
}));
