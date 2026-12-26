import { useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { TextInput } from '../../ui/form/TextInput';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { authApi } from '../../api/authApi';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);

    try {
      const json = await authApi.forgotPassword({ email });
      setSuccess(json.message);
      setEmail('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <AlertMessage status="danger" title={error} role="alert" />}
      {success && <AlertMessage status="success" title="Check your email" description={success} role="status" />}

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

      <Button type="submit" variant="primary" className="w-full" isDisabled={submitting}>
        {submitting && <Spinner size="sm" />}
        {submitting ? 'Sending link...' : 'Send reset link'}
      </Button>
    </form>
  );
}
