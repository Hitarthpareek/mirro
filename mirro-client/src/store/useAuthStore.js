import { create } from 'zustand';
import { authApi, configureAuthCallbacks, setAccessToken } from '../api/authApi';
import { clearBoardOfflineCaches } from '../components/board/canvas/offlineCache';

export const useAuthStore = create((set) => ({
  user: null,
  isLoading: true,
  error: null,

  setUser: (user) => set({ user }),
  clearError: () => set({ error: null }),

  initAuth: async () => {
    set({ isLoading: true, error: null });
    const data = await authApi.refresh();
    if (data?.user) {
      set({ user: data.user, isLoading: false });
    } else {
      setAccessToken(null);
      set({ user: null, isLoading: false });
    }
  },

  register: async ({ name, email, password }) => {
    set({ error: null });
    const json = await authApi.register({ name, email, password });
    setAccessToken(json.data.accessToken);
    set({ user: json.data.user });
    return json.data.user;
  },

  login: async ({ email, password }) => {
    set({ error: null });
    const json = await authApi.login({ email, password });
    setAccessToken(json.data.accessToken);
    set({ user: json.data.user });
    return json.data.user;
  },

  logout: async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local state even if the session was already revoked server-side
    } finally {
      setAccessToken(null);
      await clearBoardOfflineCaches();
      set({ user: null, error: null });
    }
  },

  logoutAll: async () => {
    await authApi.logoutAll();
    setAccessToken(null);
    await clearBoardOfflineCaches();
    set({ user: null, error: null });
  },

  updateProfile: async (payload) => {
    const json = await authApi.updateMe(payload);
    set({ user: json.data.user });
    return json.data.user;
  },

  refreshProfile: async () => {
    const json = await authApi.getMe();
    set({ user: json.data.user });
    return json.data.user;
  },
}));

// Keep store synced when apiRequest silently refreshes or expires a session
configureAuthCallbacks({
  onRefresh: (data) => {
    if (data?.user) {
      useAuthStore.setState({ user: data.user });
    }
  },
  onFail: () => {
    useAuthStore.setState({ user: null });
  },
});
