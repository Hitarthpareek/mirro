import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { useAuthStore } from '../../store/useAuthStore';

export function RegisterForm() {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate('/workspaces', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <AlertMessage status="danger" title={error} role="alert" />}

      <TextInput
        name="name"
        label="Full name"
        placeholder="Jane Doe"
        value={name}
        onChange={setName}
        autoComplete="name"
        isRequired
      />

      <TextInput
        name="email"
        type="email"
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChange={setEmail}
        autoComplete="email"
        isRequired
      />

      <TextInput
        name="password"
        type="password"
        label="Password"
        placeholder="At least 8 characters"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        isRequired
      />

      <TextInput
        name="confirmPassword"
        type="password"
        label="Confirm password"
        placeholder="Re-enter your password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        isRequired
      />

      <Button type="submit" variant="primary" className="w-full" isDisabled={submitting}>
        {submitting && <Spinner size="sm" />}
        {submitting ? 'Creating account...' : 'Create account'}
      </Button>
    </form>
  );
}
