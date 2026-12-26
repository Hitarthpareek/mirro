import { useState } from 'react';
import { Button, Card, Spinner } from '@heroui/react';
import { Avatar, colorFor } from '../../ui/Avatar';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { useAuthStore } from '../../store/useAuthStore';

export function ProfileCard() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);

    try {
      await updateProfile({
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
      });
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6">
      <Card.Header className="flex flex-row items-center gap-4 pb-4">
        <Avatar
          name={user?.name || ''}
          src={user?.avatarUrl || undefined}
          color={colorFor(user?.name || '')}
          size="lg"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <Card.Title className="truncate">{user?.name}</Card.Title>
          <Card.Description className="truncate">{user?.email}</Card.Description>
        </div>
      </Card.Header>

      <Card.Content>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <AlertMessage status="danger" title={error} role="alert" />}
          {success && <AlertMessage status="success" title={success} role="status" />}

          <TextInput
            name="name"
            label="Full name"
            value={name}
            onChange={setName}
            isRequired
          />

          <TextInput
            name="avatarUrl"
            type="url"
            label="Avatar URL"
            placeholder="https://example.com/avatar.png"
            description="Optional link to your profile picture."
            value={avatarUrl}
            onChange={setAvatarUrl}
          />

          <Button type="submit" variant="primary" isDisabled={saving}>
            {saving && <Spinner size="sm" />}
            {saving ? 'Saving...' : 'Save profile'}
          </Button>
        </form>
      </Card.Content>
    </Card>
  );
}
