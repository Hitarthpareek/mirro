import { useNavigate } from 'react-router-dom';
import { Button, Card } from '@heroui/react';
import { Pencil, Trash2 } from 'lucide-react';
import { Avatar, colorFor } from '../../ui/Avatar';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { StatusChip } from '../../ui/StatusChip';
import { ROLE_META } from './roleMeta';

export function BoardCard({ board, isShared = false, onRename, onDelete }) {
  const navigate = useNavigate();
  const isOwner = board.role === 'OWNER';
  const roleInfo = ROLE_META[board.role] || ROLE_META.VIEWER;

  function openBoard() {
    navigate(`/boards/${board.id}`);
  }

  return (
    <Card className="flex flex-col justify-between p-5 transition-colors hover:bg-surface-secondary/50">
      <div
        role="button"
        tabIndex={0}
        onClick={openBoard}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openBoard();
          }
        }}
        className="cursor-pointer space-y-2 text-left outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="truncate text-base font-semibold leading-snug">{board.title}</h3>
          <StatusChip color={roleInfo.color} size="sm" className="shrink-0">
            {roleInfo.label}
          </StatusChip>
        </div>

        {board.description ? (
          <p className="line-clamp-2 text-sm text-muted">{board.description}</p>
        ) : (
          <p className="text-sm text-muted/70">No description</p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-separator pt-3">
        {isShared ? (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar
              name={board.owner?.name || ''}
              src={board.owner?.avatarUrl || undefined}
              color={colorFor(board.owner?.name || '')}
              size="sm"
              variant="soft"
              aria-hidden="true"
            />
            <span className="truncate text-xs text-muted">
              Shared by <span className="font-medium text-foreground">{board.owner?.name || 'Unknown'}</span>
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted">
            Updated {new Date(board.updatedAt).toLocaleDateString()}
          </span>
        )}

        {isOwner && (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              aria-label={`Rename ${board.title}`}
              onPress={() => onRename?.(board)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>

            <ConfirmDialog
              trigger={
                <Button size="sm" variant="ghost" isIconOnly aria-label={`Delete ${board.title}`}>
                  <Trash2 className="size-4 text-danger" aria-hidden="true" />
                </Button>
              }
              title={`Delete "${board.title}"?`}
              description="This board will be removed from your list and inaccessible to shared members."
              confirmLabel="Delete"
              onConfirm={() => onDelete?.(board)}
            />
          </div>
        )}
      </div>
    </Card>
  );
}
