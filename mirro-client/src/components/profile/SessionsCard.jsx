import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Spinner } from '@heroui/react';
import { Monitor, Trash2 } from 'lucide-react';
import { StatusChip } from '../../ui/StatusChip';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { EmptyState } from '../../ui/EmptyState';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { authApi } from '../../api/authApi';
import { useAuthStore } from '../../store/useAuthStore';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString();
}

export function SessionsCard({ refreshKey }) {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const logoutAll = useAuthStore((s) => s.logoutAll);

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revokingId, setRevokingId] = useState(null);

  useEffect(() => {
    let active = true;

    authApi
      .listSessions()
      .then((json) => {
        if (!active) return;
        setSessions(json.data.sessions || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  async function handleRevoke(session) {
    setError('');
    setRevokingId(session.id);
    try {
      await authApi.revokeSession(session.id);
      if (session.isCurrent) {
        await logout();
        navigate('/login', { replace: true });
        return;
      }
      setSessions((prev) => prev.filter((item) => item.id !== session.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setRevokingId(null);
    }
  }

  async function handleLogoutAll() {
    setError('');
    try {
      await logoutAll();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Card className="p-6">
      <Card.Header className="flex flex-wrap items-start justify-between gap-3 pb-4">
        <div>
          <Card.Title>Active sessions</Card.Title>
          <Card.Description>Manage devices currently signed into your account.</Card.Description>
        </div>

        <ConfirmDialog
          trigger={<Button size="sm" variant="danger">Sign out all devices</Button>}
          title="Sign out from all devices?"
          description="Every active session, including this one, will be revoked immediately."
          confirmLabel="Sign out all"
          onConfirm={handleLogoutAll}
        />
      </Card.Header>

      <Card.Content className="space-y-3">
        {error && <AlertMessage status="danger" title={error} role="alert" />}

        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : sessions.length === 0 ? (
          <EmptyState icon={Monitor} description="No active sessions found." className="py-6" />
        ) : (
          <ul className="divide-y divide-border">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Monitor className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium truncate">
                        Session {session.id.slice(0, 8)}
                      </span>
                      {session.isCurrent && (
                        <StatusChip color="success" size="sm">
                          Current
                        </StatusChip>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      Created {formatDate(session.createdAt)} · Expires {formatDate(session.expiresAt)}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="ghost"
                  isDisabled={revokingId === session.id}
                  onPress={() => handleRevoke(session)}
                >
                  {revokingId === session.id ? (
                    <Spinner size="sm" />
                  ) : (
                    <Trash2 className="size-4" aria-hidden="true" />
                  )}
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card.Content>
    </Card>
  );
}
