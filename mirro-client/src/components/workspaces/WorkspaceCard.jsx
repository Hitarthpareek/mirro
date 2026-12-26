import { useNavigate } from 'react-router-dom';
import { Button, Card } from '@heroui/react';
import { FolderKanban, LayoutGrid, Pencil, Trash2, Users } from 'lucide-react';
import { Avatar, colorFor } from '../../ui/Avatar';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { StatusChip } from '../../ui/StatusChip';
import { WORKSPACE_ROLE_META } from './workspaceRoleMeta';

export function WorkspaceCard({ workspace, isShared = false, onRename, onDelete }) {
  const navigate = useNavigate();
  const isOwner = workspace.role === 'OWNER';
  const roleInfo = WORKSPACE_ROLE_META[workspace.role] || WORKSPACE_ROLE_META.VIEWER;

  function openWorkspace() {
    navigate(`/workspaces/${workspace.id}`);
  }

  return (
    <Card className="flex flex-col justify-between p-5 transition-colors hover:bg-surface-secondary/50">
      <div
        role="button"
        tabIndex={0}
        onClick={openWorkspace}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openWorkspace();
          }
        }}
        className="cursor-pointer space-y-2.5 text-left outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="shrink-0 rounded-lg bg-accent/10 p-2 text-accent">
              <FolderKanban className="size-4" aria-hidden="true" />
            </div>
            <h3 className="truncate text-base font-semibold leading-snug">{workspace.name}</h3>
          </div>
          <StatusChip color={roleInfo.color} size="sm" className="shrink-0">
            {roleInfo.label}
          </StatusChip>
        </div>

        {workspace.description ? (
          <p className="line-clamp-2 text-sm text-muted">{workspace.description}</p>
        ) : (
          <p className="text-sm text-muted/70">No description</p>
        )}

        <div className="flex items-center gap-4 pt-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            {workspace.boardCount ?? 0} {workspace.boardCount === 1 ? 'board' : 'boards'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden="true" />
            {workspace.memberCount ?? 1} {workspace.memberCount === 1 ? 'member' : 'members'}
          </span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-separator pt-3">
        {isShared ? (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar
              name={workspace.creator?.name || ''}
              src={workspace.creator?.avatarUrl || undefined}
              color={colorFor(workspace.creator?.name || '')}
              size="sm"
              variant="soft"
              aria-hidden="true"
            />
            <span className="truncate text-xs text-muted">
              Shared by{' '}
              <span className="font-medium text-foreground">
                {workspace.creator?.name || 'Unknown'}
              </span>
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted">
            Updated {new Date(workspace.updatedAt).toLocaleDateString()}
          </span>
        )}

        {isOwner && (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              aria-label={`Edit ${workspace.name}`}
              onPress={() => onRename?.(workspace)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>

            <ConfirmDialog
              trigger={
                <Button size="sm" variant="ghost" isIconOnly aria-label={`Delete ${workspace.name}`}>
                  <Trash2 className="size-4 text-danger" aria-hidden="true" />
                </Button>
              }
              title={`Delete "${workspace.name}"?`}
              description="The workspace will be removed, but boards added to it will remain safe in My boards."
              confirmLabel="Delete"
              onConfirm={() => onDelete?.(workspace)}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
