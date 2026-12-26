import { Navigate, Outlet } from 'react-router-dom';
import { Spinner } from '@heroui/react';
import { useAuthStore } from '../store/useAuthStore';

export function GuestRoute() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/workspaces" replace />;
  }

  return <Outlet />;
}
