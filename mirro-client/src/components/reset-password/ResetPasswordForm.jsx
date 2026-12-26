import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { authApi } from '../../api/authApi';

export function ResetPasswordForm({ token, email }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({ token, newPassword });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <AlertMessage
          status="success"
          title="Password updated"
          description="Your password has been reset. You can now sign in with your new password."
          role="status"
        />
        <Link to="/login" className="block">
          <Button variant="primary" className="w-full">
            Go to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {email && (
        <p className="text-sm text-muted">
          Resetting password for <span className="font-medium text-foreground">{email}</span>
        </p>
      )}

      {error && <AlertMessage status="danger" title={error} role="alert" />}

      <TextInput
        name="newPassword"
        type="password"
        label="New password"
        placeholder="At least 8 characters"
        value={newPassword}
        onChange={setNewPassword}
        autoComplete="new-password"
        isRequired
      />

      <TextInput
        name="confirmPassword"
        type="password"
        label="Confirm new password"
        placeholder="Re-enter your new password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        isRequired
      />

      <Button type="submit" variant="primary" className="w-full" isDisabled={submitting}>
        {submitting && <Spinner size="sm" />}
        {submitting ? 'Updating password...' : 'Reset password'}
      </Button>
    </form>
  );
}
