import { useState } from 'react';
import { Button, Card, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { authApi } from '../../api/authApi';

export function ChangePasswordCard({ onPasswordChanged }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setSaving(true);
    try {
      const json = await authApi.changePassword({ currentPassword, newPassword });
      setSuccess(json.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onPasswordChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6">
      <Card.Header className="pb-4">
        <Card.Title>Change password</Card.Title>
        <Card.Description>Updating your password signs out all other active sessions.</Card.Description>
      </Card.Header>

      <Card.Content>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <AlertMessage status="danger" title={error} role="alert" />}
          {success && <AlertMessage status="success" title={success} role="status" />}

          <TextInput
            name="currentPassword"
            type="password"
            label="Current password"
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
            isRequired
          />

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
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            isRequired
          />

          <Button type="submit" variant="primary" isDisabled={saving}>
            {saving && <Spinner size="sm" />}
            {saving ? 'Updating...' : 'Update password'}
          </Button>
        </form>
      </Card.Content>
    </Card>
  );
}
