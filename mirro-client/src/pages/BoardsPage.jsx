import { useEffect, useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { Plus } from 'lucide-react';
import { boardsApi } from '../api/boardsApi';
import { AlertMessage } from '../ui/form/AlertMessage';
import { BoardCard } from '../components/boards/BoardCard';
import { BoardFormModal } from '../components/boards/BoardFormModal';
import { BoardsEmpty } from '../components/boards/BoardsEmpty';

export function BoardsPage() {
  const [owned, setOwned] = useState([]);
  const [shared, setShared] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editingBoard, setEditingBoard] = useState(null);

  useEffect(() => {
    let active = true;

    boardsApi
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

  async function handleCreate(payload) {
    const json = await boardsApi.create(payload);
    setOwned((prev) => [json.data.board, ...prev]);
  }

  async function handleRename(payload) {
    if (!editingBoard) return;
    const json = await boardsApi.update(editingBoard.id, payload);
    setOwned((prev) => prev.map((b) => (b.id === editingBoard.id ? json.data.board : b)));
  }

  async function handleDelete(board) {
    setError('');
    try {
      await boardsApi.remove(board.id);
      setOwned((prev) => prev.filter((b) => b.id !== board.id));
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

  return (
    <div className="space-y-8 py-2">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted">
          Create your own boards or open boards shared with you.
        </p>
        <Button variant="primary" onPress={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          New board
        </Button>
      </div>

      {error && <AlertMessage status="danger" title={error} role="alert" />}

      <section className="space-y-4">
        <h2 className="text-base font-semibold">My boards ({owned.length})</h2>
        {owned.length === 0 ? (
          <BoardsEmpty
            action={
              <Button variant="primary" size="sm" onPress={() => setCreateOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Create board
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {owned.map((board) => (
              <BoardCard
                key={board.id}
                board={board}
                onRename={setEditingBoard}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Shared with me ({shared.length})</h2>
        {shared.length === 0 ? (
          <BoardsEmpty
            title="No shared boards"
            description="Boards other users share with you will appear here."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shared.map((board) => (
              <BoardCard key={board.id} board={board} isShared />
            ))}
          </div>
        )}
      </section>

      {createOpen && (
        <BoardFormModal
          key="create-board"
          isOpen={createOpen}
          onOpenChange={setCreateOpen}
          mode="create"
          onSubmit={handleCreate}
        />
      )}

      {editingBoard && (
        <BoardFormModal
          key={editingBoard.id}
          isOpen={Boolean(editingBoard)}
          onOpenChange={(open) => {
            if (!open) setEditingBoard(null);
          }}
          mode="edit"
          initialBoard={editingBoard}
          onSubmit={handleRename}
        />
      )}
    </div>
  );
}
