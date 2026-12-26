import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
import { useNotificationsStore } from './store/useNotificationsStore';
import { GuestRoute } from './routes/GuestRoute';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { DashboardLayout } from './components/shared/DashboardLayout';
import { NotificationToast } from './components/shared/NotificationToast';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { WorkspacesPage } from './pages/WorkspacesPage';
import { WorkspaceDetailPage } from './pages/WorkspaceDetailPage';
import { BoardsPage } from './pages/BoardsPage';
import { BoardPage } from './pages/BoardPage';
import { ProfilePage } from './pages/ProfilePage';

export default function App() {
  const initAuth = useAuthStore((s) => s.initAuth);
  const user = useAuthStore((s) => s.user);
  const startStream = useNotificationsStore((s) => s.startStream);
  const stopStream = useNotificationsStore((s) => s.stopStream);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  useEffect(() => {
    if (user?.id) {
      startStream();
    } else {
      stopStream();
    }
    return () => {
      stopStream();
    };
  }, [user?.id, startStream, stopStream]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/workspaces" replace />} />

        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/boards/:boardId" element={<BoardPage />} />
          <Route element={<DashboardLayout />}>
            <Route path="/workspaces" element={<WorkspacesPage />} />
            <Route path="/workspaces/:workspaceId" element={<WorkspaceDetailPage />} />
            <Route path="/boards" element={<BoardsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/account" element={<Navigate to="/profile" replace />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/workspaces" replace />} />
      </Routes>
      <NotificationToast />
    </BrowserRouter>
  );
}
