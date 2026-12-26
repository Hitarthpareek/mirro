import { useEffect, useState } from 'react';
import { Button, Card, Spinner } from '@heroui/react';
import { FolderPlus, Plus } from 'lucide-react';
import { workspacesApi } from '../api/workspacesApi';
import { AlertMessage } from '../ui/form/AlertMessage';
import { TextInput } from '../ui/form/TextInput';
import { WorkspaceCard } from '../components/workspaces/WorkspaceCard';
import { WorkspaceFormModal } from '../components/workspaces/WorkspaceFormModal';
import { WorkspacesEmpty } from '../components/workspaces/WorkspacesEmpty';

export function WorkspacesPage() {
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Inline quick create workspace section
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [editingWorkspace, setEditingWorkspace] = useState(null);

  useEffect(() => {
    let active = true;

    workspacesApi
      .list()
      .then((json) => {
        if (!active) return;
        setOwned(json.data.owned || []);
        setShared(json.data.shared || []);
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
  }, []);

  async function handleQuickCreate(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setCreateError('Workspace name is required.');
      return;
    }

    setCreateError('');
    setCreating(true);
    try {
      const json = await workspacesApi.create({
        name: trimmed,
        description: description.trim() || null,
      });
      setOwned((prev) => [json.data.workspace, ...prev]);
      setName('');
      setDescription('');
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdate(payload) {
    if (!editingWorkspace) return;
    const json = await workspacesApi.update(editingWorkspace.id, payload);
    setOwned((prev) =>
      prev.map((w) => (w.id === editingWorkspace.id ? json.data.workspace : w))
    );
  }

  async function handleDelete(workspace) {
    setError('');
    try {
      await workspacesApi.remove(workspace.id);
      setOwned((prev) => prev.filter((w) => w.id !== workspace.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-8 py-2">
      {/* Create workspace section */}
      <Card className="p-5 sm:p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-accent/10 p-2.5 text-accent">
              <FolderPlus className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Create workspace</h2>
              <p className="text-sm text-muted">
                Organize related boards together and share default view access with your team.
              </p>
            </div>
          </div>

          {createError && <AlertMessage status="danger" title={createError} role="alert" />}

          <form
            onSubmit={handleQuickCreate}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <TextInput
              name="workspaceName"
              label="Workspace name"
              placeholder="e.g. Engineering Hub"
              value={name}
              onChange={setName}
              isRequired
            />
            <TextInput
              name="workspaceDescription"
              label="Description (optional)"
              placeholder="Short summary of this workspace"
              value={description}
              onChange={setDescription}
            />
            <Button
              type="submit"
              variant="primary"
              className="h-10 shrink-0"
              isDisabled={creating}
            >
              {creating ? <Spinner size="sm" /> : <Plus className="size-4" aria-hidden="true" />}
              Create
            </Button>
          </form>
        </div>
      </Card>

      {error && <AlertMessage status="danger" title={error} role="alert" />}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-base font-semibold">My workspaces ({owned.length})</h2>
            {owned.length === 0 ? (
              <WorkspacesEmpty />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {owned.map((workspace) => (
                  <WorkspaceCard
                    key={workspace.id}
                    workspace={workspace}
                    onRename={setEditingWorkspace}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-base font-semibold">Shared with me ({shared.length})</h2>
            {shared.length === 0 ? (
              <Card className="p-6 text-center text-sm text-muted">
                Workspaces other users share with you will appear here.
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {shared.map((workspace) => (
                  <WorkspaceCard
                    key={workspace.id}
                    workspace={workspace}
                    isShared
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {editingWorkspace && (
        <WorkspaceFormModal
          key={editingWorkspace.id}
          isOpen={Boolean(editingWorkspace)}
          onOpenChange={(open) => {
            if (!open) setEditingWorkspace(null);
          }}
          mode="edit"
          initialWorkspace={editingWorkspace}
          onSubmit={handleUpdate}
        />
      )}
    </div>
  );
}
