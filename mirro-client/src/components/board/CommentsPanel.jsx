import { useEffect, useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { CheckCircle2, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { boardsApi } from '../../api/boardsApi';
import { commentsApi } from '../../api/commentsApi';
import { useAuthStore } from '../../store/useAuthStore';
import { Avatar, colorFor } from '../../ui/Avatar';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';

function findMentionQuery(text, cursorPos) {
  const before = text.slice(0, cursorPos);
  const match = before.match(/(?:^|\s)@([^\s@]*)$/);
  if (!match) return null;
  return {
    query: match[1].toLowerCase(),
    start: before.length - match[1].length - 1,
  };
}

function MentionInput({
  value,
  onChange,
  mentionedIds,
  onMentionedIdsChange,
  members,
  placeholder,
  onSubmit,
  disabled,
  submitLabel = 'Post',
}) {
  const [mentionState, setMentionState] = useState(null);

  const suggestions = mentionState
    ? members.filter(
        (m) =>
          m.name.toLowerCase().includes(mentionState.query) ||
          m.email.toLowerCase().includes(mentionState.query)
      )
    : [];

  function handleTextChange(e) {
    const next = e.target.value;
    const pos = e.target.selectionStart ?? next.length;
    onChange(next);
    setMentionState(findMentionQuery(next, pos));
  }

  function insertMention(person) {
    if (!mentionState) return;
    const before = value.slice(0, mentionState.start);
    const after = value.slice(mentionState.start + mentionState.query.length + 1);
    const nextValue = `${before}@${person.name} ${after}`;
    onChange(nextValue);
    if (!mentionedIds.includes(person.id)) {
      onMentionedIdsChange([...mentionedIds, person.id]);
    }
    setMentionState(null);
  }

  return (
    <div className="relative space-y-2">
      <textarea
        rows={2}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={handleTextChange}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setMentionState(null);
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onSubmit();
          }
        }}
        className="w-full resize-none rounded-xl border border-separator bg-background px-3 py-2 text-sm outline-none focus:border-accent"
      />

      {mentionState && suggestions.length > 0 && (
        <ul className="max-h-40 overflow-y-auto rounded-xl border border-separator bg-background shadow-md">
          {suggestions.slice(0, 6).map((person) => (
            <li key={person.id}>
              <button
                type="button"
                onClick={() => insertMention(person)}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-secondary"
              >
                <Avatar
                  name={person.name}
                  src={person.avatarUrl || undefined}
                  color={colorFor(person.name)}
                  size="sm"
                  variant="soft"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{person.name}</p>
                  <p className="truncate text-[11px] text-muted">{person.email}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">Type @ to mention someone</span>
        <Button size="sm" variant="primary" isDisabled={disabled || !value.trim()} onPress={onSubmit}>
          <Send className="size-3.5" aria-hidden="true" />
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function CommentsPanel({
  boardId,
  role,
  selectedObjectId,
  initialFilterMode = 'all',
  onThreadsChanged,
  isOpen,
  onClose,
}) {
  const currentUserId = useAuthStore((s) => s.user?.id || null);
  const canComment = role === 'OWNER' || role === 'EDITOR' || role === 'COMMENTER';
  const isOwner = role === 'OWNER';

  const [threads, setThreads] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filterMode, setFilterMode] = useState(initialFilterMode); // 'all' | 'selected'
  const [showResolved, setShowResolved] = useState(false);

  const [newText, setNewText] = useState('');
  const [newMentionIds, setNewMentionIds] = useState([]);
  const [posting, setPosting] = useState(false);

  const [replyingToId, setReplyingToId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replyMentionIds, setReplyMentionIds] = useState([]);

  const activeObjectFilter = filterMode === 'selected' && selectedObjectId ? selectedObjectId : undefined;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    Promise.all([
      commentsApi.list(boardId, { objectId: activeObjectFilter, includeResolved: showResolved }),
      boardsApi.listMembers(boardId),
    ])
      .then(([commentsJson, membersJson]) => {
        if (!active) return;
        setThreads(commentsJson.data.threads || []);
        const list = [];
        if (membersJson.data.owner) list.push(membersJson.data.owner);
        for (const m of membersJson.data.members || []) {
          if (m.user) list.push(m.user);
        }
        setMembers(list.filter((u) => u.id !== currentUserId));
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
  }, [activeObjectFilter, boardId, currentUserId, isOpen, showResolved]);

  async function reloadThreads() {
    const json = await commentsApi.list(boardId, {
      objectId: activeObjectFilter,
      includeResolved: showResolved,
    });
    setThreads(json.data.threads || []);
    onThreadsChanged?.();
  }

  async function handleCreateThread() {
    if (!canComment || !newText.trim()) return;
    setError('');
    setPosting(true);
    try {
      await commentsApi.create(boardId, {
        content: newText.trim(),
        objectId: selectedObjectId || null,
        mentionedUserIds: newMentionIds,
      });
      setNewText('');
      setNewMentionIds([]);
      await reloadThreads();
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  }

  async function handleReply(parentId) {
    if (!canComment || !replyText.trim()) return;
    setError('');
    setPosting(true);
    try {
      await commentsApi.create(boardId, {
        content: replyText.trim(),
        parentId,
        mentionedUserIds: replyMentionIds,
      });
      setReplyText('');
      setReplyMentionIds([]);
      setReplyingToId(null);
      await reloadThreads();
    } catch (err) {
      setError(err.message);
    } finally {
      setPosting(false);
    }
  }

  async function handleToggleResolve(thread) {
    setError('');
    try {
      await commentsApi.resolve(boardId, thread.id, !thread.resolvedAt);
      await reloadThreads();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(commentId) {
    setError('');
    try {
      await commentsApi.remove(boardId, commentId);
      await reloadThreads();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!isOpen) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-separator bg-background shadow-lg sm:top-13">
      <div className="flex items-center justify-between border-b border-separator px-4 py-3">
        <h2 className="text-sm font-semibold">Comments</h2>
        <Button isIconOnly size="sm" variant="ghost" aria-label="Close comments" onPress={onClose}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-separator px-4 py-2">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={filterMode === 'all' ? 'primary' : 'ghost'}
            onPress={() => setFilterMode('all')}
          >
            All
          </Button>
          <Button
            size="sm"
            variant={filterMode === 'selected' ? 'primary' : 'ghost'}
            isDisabled={!selectedObjectId}
            onPress={() => setFilterMode('selected')}
          >
            Selected
          </Button>
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
          />
          Resolved
        </label>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {error && <AlertMessage status="danger" title={error} role="alert" />}

        {loading ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : threads.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            {filterMode === 'selected'
              ? 'No comments on this object yet.'
              : 'No comments yet. Start a thread below.'}
          </p>
        ) : (
          threads.map((thread) => (
            <div key={thread.id} className="space-y-2.5 rounded-2xl border border-separator p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar
                    name={thread.author?.name || '?'}
                    src={thread.author?.avatarUrl || undefined}
                    color={colorFor(thread.author?.name || '')}
                    size="sm"
                    variant="soft"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{thread.author?.name}</p>
                    <p className="text-[11px] text-muted">
                      {new Date(thread.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {thread.resolvedAt && (
                  <StatusChip color="success" size="sm">
                    Resolved
                  </StatusChip>
                )}
              </div>

              {thread.objectId && (
                <p className="text-[11px] text-muted">
                  Object <span className="font-mono">{thread.objectId.slice(0, 8)}</span>
                </p>
              )}

              <p className="whitespace-pre-wrap text-sm">{thread.content}</p>

              {canComment && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingToId(replyingToId === thread.id ? null : thread.id);
                      setReplyText('');
                      setReplyMentionIds([]);
                    }}
                    className="cursor-pointer text-xs font-medium text-accent hover:underline"
                  >
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleResolve(thread)}
                    className="flex cursor-pointer items-center gap-1 text-xs text-muted hover:text-foreground"
                  >
                    {thread.resolvedAt ? (
                      <>
                        <RotateCcw className="size-3" aria-hidden="true" /> Reopen
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-3" aria-hidden="true" /> Resolve
                      </>
                    )}
                  </button>
                  {(isOwner || thread.authorId === currentUserId) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(thread.id)}
                      className="ml-auto cursor-pointer text-muted hover:text-danger"
                      aria-label="Delete thread"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {thread.replies?.length > 0 && (
                <div className="space-y-2 border-l-2 border-separator pl-3 pt-1">
                  {thread.replies.map((reply) => (
                    <div key={reply.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">{reply.author?.name}</span>
                        {canComment && (isOwner || reply.authorId === currentUserId) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(reply.id)}
                            className="cursor-pointer text-muted hover:text-danger"
                            aria-label="Delete reply"
                          >
                            <Trash2 className="size-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-xs text-foreground/90">
                        {reply.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {canComment && replyingToId === thread.id && (
                <div className="pt-2">
                  <MentionInput
                    value={replyText}
                    onChange={setReplyText}
                    mentionedIds={replyMentionIds}
                    onMentionedIdsChange={setReplyMentionIds}
                    members={members}
                    placeholder="Write a reply…"
                    submitLabel="Reply"
                    disabled={posting}
                    onSubmit={() => handleReply(thread.id)}
                  />
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="border-t border-separator p-4">
        {canComment ? (
          <div className="space-y-2">
            {selectedObjectId && (
              <p className="text-[11px] text-muted">
                Attaching to object <span className="font-mono">{selectedObjectId.slice(0, 8)}</span>
              </p>
            )}
            <MentionInput
              value={newText}
              onChange={setNewText}
              mentionedIds={newMentionIds}
              onMentionedIdsChange={setNewMentionIds}
              members={members}
              placeholder="Write a comment…"
              disabled={posting}
              onSubmit={handleCreateThread}
            />
          </div>
        ) : (
          <p className="text-center text-xs text-muted">
            Viewers can read comments but cannot post or reply.
          </p>
        )}
      </div>
    </aside>
  );
}
