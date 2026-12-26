import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { useAuthStore } from '../../store/useAuthStore';

export function LoginForm() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login({ email, password });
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
        name="email"
        type="email"
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChange={setEmail}
        autoComplete="email"
        isRequired
      />

      <div className="space-y-1.5">
        <TextInput
          name="password"
          type="password"
          label="Password"
          placeholder="Enter your password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          isRequired
        />
        <div className="text-right">
          <Link to="/forgot-password" className="text-xs font-medium text-accent hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>

      <Button type="submit" variant="primary" className="w-full" isDisabled={submitting}>
        {submitting && <Spinner size="sm" />}
        {submitting ? 'Signing in...' : 'Sign in'}
      </Button>
    </form>
  );
}
