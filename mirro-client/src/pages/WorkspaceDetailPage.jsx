import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Spinner } from '@heroui/react';
import { ArrowLeft, Plus, Share2, Trash2, Users } from 'lucide-react';
import { workspacesApi } from '../api/workspacesApi';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusChip } from '../ui/StatusChip';
import { AlertMessage } from '../ui/form/AlertMessage';
import { ROLE_META } from '../components/boards/roleMeta';
import { WORKSPACE_ROLE_META } from '../components/workspaces/workspaceRoleMeta';
import { AddBoardToWorkspaceModal } from '../components/workspaces/AddBoardToWorkspaceModal';
import { ManageWorkspaceAccessModal } from '../components/workspaces/ManageWorkspaceAccessModal';

export function WorkspaceDetailPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addBoardOpen, setAddBoardOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let active = true;

    workspacesApi
      .getById(workspaceId)
      .then((json) => {
        if (!active) return;
        setWorkspace(json.data.workspace);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setWorkspace(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workspaceId]);

  async function handleRemoveBoard(boardId) {
    setError('');
    try {
      await workspacesApi.removeBoard(workspaceId, boardId);
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              boards: prev.boards.filter((b) => b.id !== boardId),
              boardCount: Math.max(0, prev.boards.length - 1),
            }
          : prev
      );
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10">
        <AlertMessage
          status="danger"
          title="Unable to open workspace"
          description={error}
          role="alert"
        />
        <Link to="/workspaces" className="block">
          <Button variant="primary" className="w-full">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to workspaces
          </Button>
        </Link>
      </div>
    );
  }

  const isOwner = workspace.role === 'OWNER';
  const canManageBoards = workspace.role === 'OWNER' || workspace.role === 'EDITOR';
  const roleInfo = WORKSPACE_ROLE_META[workspace.role] || WORKSPACE_ROLE_META.VIEWER;
  const boards = workspace.boards || [];

  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Link to="/workspaces">
            <Button isIconOnly variant="ghost" size="sm" aria-label="Back to workspaces">
              <ArrowLeft className="size-4.5" aria-hidden="true" />
            </Button>
          </Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="truncate text-xl font-semibold">{workspace.name}</h1>
              <StatusChip color={roleInfo.color} size="sm">
                {roleInfo.label}
              </StatusChip>
            </div>
            {workspace.description && (
              <p className="text-sm text-muted">{workspace.description}</p>
            )}
            <p className="inline-flex items-center gap-1 text-xs text-muted">
              <Users className="size-3.5" aria-hidden="true" />
              {workspace.memberCount} {workspace.memberCount === 1 ? 'member' : 'members'} with access
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {canManageBoards && (
            <Button variant="secondary" size="sm" onPress={() => setAddBoardOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Add board
            </Button>
          )}
          <Button variant="primary" size="sm" onPress={() => setShareOpen(true)}>
            <Share2 className="size-4" aria-hidden="true" />
            Share
          </Button>
        </div>
      </div>

      {error && <AlertMessage status="danger" title={error} role="alert" />}

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Boards ({boards.length})</h2>
        {boards.length === 0 ? (
          <Card className="space-y-3 p-10 text-center">
            <p className="text-sm font-medium">No boards in this workspace yet</p>
            <p className="text-xs text-muted">
              {canManageBoards
                ? 'Add any of your existing boards to group them here.'
                : 'Boards added by workspace owners or editors will appear here.'}
            </p>
            {canManageBoards && (
              <div className="pt-1">
                <Button variant="primary" size="sm" onPress={() => setAddBoardOpen(true)}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add board
                </Button>
              </div>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => {
              const boardRoleInfo = ROLE_META[board.role] || ROLE_META.VIEWER;

              return (
                <Card
                  key={board.id}
                  className="flex flex-col justify-between p-5 transition-colors hover:bg-surface-secondary/50"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/boards/${board.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/boards/${board.id}`);
                      }
                    }}
                    className="cursor-pointer space-y-2 text-left outline-none"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="truncate text-base font-semibold leading-snug">
                        {board.title}
                      </h3>
                      <StatusChip color={boardRoleInfo.color} size="sm" className="shrink-0">
                        {boardRoleInfo.label}
                      </StatusChip>
                    </div>
                    {board.description ? (
                      <p className="line-clamp-2 text-sm text-muted">{board.description}</p>
                    ) : (
                      <p className="text-sm text-muted/70">No description</p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-separator pt-3">
                    <span className="truncate text-xs text-muted">
                      {board.accessSource === 'workspace'
                        ? 'View via workspace'
                        : `Owner: ${board.owner?.name || 'Unknown'}`}
                    </span>

                    {canManageBoards && (
                      <ConfirmDialog
                        trigger={
                          <Button
                            size="sm"
                            variant="ghost"
                            isIconOnly
                            aria-label={`Remove ${board.title} from workspace`}
                          >
                            <Trash2 className="size-4 text-danger" aria-hidden="true" />
                          </Button>
                        }
                        status="warning"
                        title={`Remove "${board.title}" from workspace?`}
                        description="The board itself will NOT be deleted — it will only be unlinked from this workspace."
                        confirmLabel="Remove"
                        onConfirm={() => handleRemoveBoard(board.id)}
                      />
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {addBoardOpen && canManageBoards && (
        <AddBoardToWorkspaceModal
          key={`add-board-${workspace.id}`}
          workspaceId={workspace.id}
          existingBoardIds={boards.map((b) => b.id)}
          isOpen={addBoardOpen}
          onOpenChange={setAddBoardOpen}
          onBoardAdded={(addedBoard) => {
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    boards: [addedBoard, ...prev.boards],
                    boardCount: prev.boards.length + 1,
                  }
                : prev
            );
          }}
        />
      )}

      {shareOpen && (
        <ManageWorkspaceAccessModal
          key={`share-ws-${workspace.id}`}
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          isOwner={isOwner}
          isOpen={shareOpen}
          onOpenChange={setShareOpen}
          onMembersChanged={(memberCount) => {
            setWorkspace((prev) => (prev ? { ...prev, memberCount } : prev));
          }}
        />
      )}
    </div>
  );
}
