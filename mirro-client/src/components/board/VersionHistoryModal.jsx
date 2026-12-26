import { useEffect, useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { History, RotateCcw, Save } from 'lucide-react';
import { boardsApi } from '../../api/boardsApi';
import { Avatar, colorFor } from '../../ui/Avatar';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { TextInput } from '../../ui/form/TextInput';

export function VersionHistoryModal({ boardId, boardTitle, canEdit, isOpen, onOpenChange }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [versionName, setVersionName] = useState('');
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    boardsApi
      .listVersions(boardId)
      .then((json) => {
        if (!active) return;
        setVersions(json.data.versions || []);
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
  }, [boardId, isOpen]);

  async function handleSave(e) {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const json = await boardsApi.saveVersion(boardId, {
        name: versionName.trim() || undefined,
      });
      setVersions((prev) => [json.data.version, ...prev]);
      setVersionName('');
      setSuccess(`Saved "${json.data.version.name}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRestore(version) {
    if (!canEdit) return;
    setError('');
    setSuccess('');
    setRestoringId(version.id);
    try {
      const json = await boardsApi.restoreVersion(boardId, version.id);
      const { undoSnapshot, restoredVersion } = json.data;
      if (undoSnapshot) {
        setVersions((prev) => [undoSnapshot, ...prev]);
      }
      setSuccess(
        `Restored "${restoredVersion.name}" live across all connected browsers. A backup snapshot was saved.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-xl">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="flex items-center gap-2 pr-6">
              <History className="size-4.5 text-accent" aria-hidden="true" />
              Version history — {boardTitle}
            </Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-5">
            {error && <AlertMessage status="danger" title={error} role="alert" />}
            {success && <AlertMessage status="success" title={success} role="status" />}

            {canEdit && (
              <form onSubmit={handleSave} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <TextInput
                    name="versionName"
                    label="Save current version"
                    placeholder="e.g. Before sprint review"
                    value={versionName}
                    onChange={setVersionName}
                  />
                </div>
                <Button type="submit" variant="primary" className="h-10 shrink-0" isDisabled={saving}>
                  {saving ? <Spinner size="sm" /> : <Save className="size-4" aria-hidden="true" />}
                  Save version
                </Button>
              </form>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium">Saved versions</p>

              {loading ? (
                <div className="flex justify-center py-6">
                  <Spinner />
                </div>
              ) : versions.length === 0 ? (
                <p className="rounded-xl border border-separator py-8 text-center text-sm text-muted">
                  No versions saved yet.
                </p>
              ) : (
                <ul className="max-h-80 divide-y divide-separator overflow-y-auto rounded-xl border border-separator">
                  {versions.map((version) => {
                    const isBackup = version.kind === 'RESTORE';
                    const isBusy = restoringId === version.id;

                    return (
                      <li
                        key={version.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={version.creator?.name || '?'}
                            src={version.creator?.avatarUrl || undefined}
                            color={colorFor(version.creator?.name || '')}
                            size="sm"
                            variant="soft"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-medium">
                                {version.name || 'Untitled version'}
                              </span>
                              <StatusChip color={isBackup ? 'warning' : 'accent'} size="sm">
                                {isBackup ? 'Backup' : 'Version'}
                              </StatusChip>
                            </div>
                            <p className="text-xs text-muted">
                              {version.creator?.name || 'Unknown'} ·{' '}
                              {new Date(version.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </div>

                        {canEdit && (
                          <ConfirmDialog
                            trigger={
                              <Button size="sm" variant="secondary" isDisabled={isBusy}>
                                {isBusy ? (
                                  <Spinner size="sm" />
                                ) : (
                                  <RotateCcw className="size-3.5" aria-hidden="true" />
                                )}
                                Restore
                              </Button>
                            }
                            status="warning"
                            title={`Restore "${version.name || 'this version'}"?`}
                            description="All connected browsers will switch to this version immediately. A backup snapshot of the current board will be saved first."
                            confirmLabel="Restore"
                            onConfirm={() => handleRestore(version)}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Close
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
