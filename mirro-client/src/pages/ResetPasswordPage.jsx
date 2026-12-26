import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Spinner } from '@heroui/react';
import { AuthLayout } from '../components/shared/AuthLayout';
import { ResetPasswordForm } from '../components/reset-password/ResetPasswordForm';
import { AlertMessage } from '../ui/form/AlertMessage';
import { authApi } from '../api/authApi';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [checking, setChecking] = useState(Boolean(token));
  const [email, setEmail] = useState('');
  const [error, setError] = useState(token ? '' : 'Missing password reset token.');

  useEffect(() => {
    if (!token) return;

    let active = true;
    authApi
      .verifyResetToken(token)
      .then((json) => {
        if (!active) return;
        setEmail(json.data.email || '');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Choose a new password for your account"
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      {checking ? (
        <div className="flex flex-col items-center gap-3 py-6">
          <Spinner />
          <p className="text-sm text-muted">Verifying reset link...</p>
        </div>
      ) : error ? (
        <div className="space-y-4">
          <AlertMessage status="danger" title="Invalid reset link" description={error} role="alert" />
          <Link to="/forgot-password" className="block">
            <Button variant="primary" className="w-full">
              Request a new reset link
            </Button>
          </Link>
        </div>
      ) : (
        <ResetPasswordForm token={token} email={email} />
      )}
    </AuthLayout>
  );
}
