import { useEffect, useState } from 'react';
import { Button, Modal, Spinner } from '@heroui/react';
import { LayoutGrid, Plus } from 'lucide-react';
import { boardsApi } from '../../api/boardsApi';
import { workspacesApi } from '../../api/workspacesApi';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { ROLE_META } from '../boards/roleMeta';

export function AddBoardToWorkspaceModal({
  workspaceId,
  existingBoardIds,
  isOpen,
  onOpenChange,
  onBoardAdded,
}) {
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    boardsApi
      .list()
      .then((json) => {
        if (!active) return;
        const all = [...(json.data.owned || []), ...(json.data.shared || [])];
        setBoards(all);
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
  }, [isOpen]);

  const existingSet = new Set(existingBoardIds || []);
  const availableBoards = boards.filter((b) => !existingSet.has(b.id));

  async function handleAdd(board) {
    setError('');
    setAddingId(board.id);
    try {
      const json = await workspacesApi.addBoard(workspaceId, board.id);
      onBoardAdded?.(json.data.board);
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingId(null);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-lg">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="flex items-center gap-2 pr-6">
              <LayoutGrid className="size-4.5 text-accent" aria-hidden="true" />
              Add board to workspace
            </Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-4">
            {error && <AlertMessage status="danger" title={error} role="alert" />}

            {loading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : availableBoards.length === 0 ? (
              <p className="rounded-xl border border-separator py-8 text-center text-sm text-muted">
                All of your boards are already added to this workspace (or create a new board first).
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-separator overflow-y-auto rounded-xl border border-separator">
                {availableBoards.map((board) => {
                  const roleInfo = ROLE_META[board.role] || ROLE_META.VIEWER;
                  const isBusy = addingId === board.id;

                  return (
                    <li
                      key={board.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{board.title}</span>
                          <StatusChip color={roleInfo.color} size="sm">
                            {roleInfo.label}
                          </StatusChip>
                        </div>
                        {board.description && (
                          <p className="truncate text-xs text-muted">{board.description}</p>
                        )}
                      </div>

                      <Button
                        size="sm"
                        variant="primary"
                        className="shrink-0"
                        isDisabled={Boolean(addingId)}
                        onPress={() => handleAdd(board)}
                      >
                        {isBusy ? <Spinner size="sm" /> : <Plus className="size-4" aria-hidden="true" />}
                        Add
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Done
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
