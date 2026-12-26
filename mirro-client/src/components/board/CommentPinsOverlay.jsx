import { useRef, useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { CheckCircle2, MessageSquare, Send, X } from 'lucide-react';
import { commentsApi } from '../../api/commentsApi';
import { Avatar, colorFor } from '../../ui/Avatar';
import { parsePinObjectId } from './canvas/commentPins';

function groupThreadsByAnchor(threads, objectBoxes) {
  const groups = new Map();

  for (const thread of threads || []) {
    if (!thread.objectId || thread.resolvedAt) continue;

    let anchor = null;
    const freePin = parsePinObjectId(thread.objectId);
    if (freePin) {
      anchor = freePin;
    } else if (objectBoxes[thread.objectId]) {
      const box = objectBoxes[thread.objectId];
      anchor = { x: box.x + box.width, y: box.y };
    }

    if (!anchor) continue;

    const existing = groups.get(thread.objectId);
    if (existing) {
      existing.threads.push(thread);
    } else {
      groups.set(thread.objectId, {
        objectId: thread.objectId,
        anchor,
        isFreePin: Boolean(freePin),
        threads: [thread],
      });
    }
  }

  return [...groups.values()];
}

export function CommentPinsOverlay({
  boardId,
  canComment,
  threads,
  objectBoxes,
  viewport,
  composer,
  onCloseComposer,
  onThreadsChanged,
}) {
  const [activeKey, setActiveKey] = useState(null);
  const [lockedKey, setLockedKey] = useState(null);
  const hoverCloseTimer = useRef(null);

  const [newText, setNewText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [replyThreadId, setReplyThreadId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState('');

  const groups = groupThreadsByAnchor(threads, objectBoxes);
  const visibleKey = lockedKey || activeKey;

  function cancelHoverClose() {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  }

  function scheduleHoverClose() {
    cancelHoverClose();
    hoverCloseTimer.current = setTimeout(() => {
      setActiveKey(null);
    }, 180);
  }

  async function handleCreatePinComment(e) {
    e.preventDefault();
    if (!composer || !newText.trim() || !canComment) return;
    setError('');
    setSubmitting(true);
    try {
      await commentsApi.create(boardId, {
        content: newText.trim(),
        objectId: composer.objectId,
      });
      setNewText('');
      onCloseComposer?.();
      onThreadsChanged?.();
      setLockedKey(composer.objectId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendReply(e, threadId) {
    e.preventDefault();
    if (!replyText.trim() || !canComment) return;
    setError('');
    setReplying(true);
    try {
      await commentsApi.create(boardId, {
        content: replyText.trim(),
        parentId: threadId,
      });
      setReplyText('');
      setReplyThreadId(null);
      onThreadsChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setReplying(false);
    }
  }

  async function handleResolve(threadId) {
    setError('');
    try {
      await commentsApi.resolve(boardId, threadId, true);
      onThreadsChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-15 overflow-hidden">
      {/* Existing comment pins (both free canvas pins and object-attached pins) */}
      {groups.map((group) => {
        const screenX = group.anchor.x * viewport.scale + viewport.x;
        const screenY = group.anchor.y * viewport.scale + viewport.y;
        const isOpen = visibleKey === group.objectId;

        return (
          <div
            key={group.objectId}
            className="pointer-events-auto absolute left-0 top-0"
            style={{
              transform: `translate3d(${screenX}px, ${screenY}px, 0)`,
              zIndex: isOpen ? 30 : 10,
            }}
            onMouseEnter={() => {
              cancelHoverClose();
              setActiveKey(group.objectId);
            }}
            onMouseLeave={() => {
              if (lockedKey !== group.objectId) {
                scheduleHoverClose();
              }
            }}
          >
            <button
              type="button"
              aria-label={`View ${group.threads.length} comment(s)`}
              onClick={() => {
                setError('');
                setLockedKey((prev) => (prev === group.objectId ? null : group.objectId));
              }}
              className={`-translate-x-1/2 -translate-y-1/2 flex h-6 min-w-6 cursor-pointer items-center justify-center gap-1 rounded-full border-2 border-white px-1.5 text-[11px] font-semibold text-white shadow-md transition-transform hover:scale-105 ${
                isOpen ? 'bg-foreground' : 'bg-accent'
              }`}
            >
              <MessageSquare className="size-3" aria-hidden="true" />
              {group.threads.length > 1 && <span>{group.threads.length}</span>}
            </button>

            {isOpen && (
              <div
                className="mt-2 w-72 max-h-80 overflow-y-auto rounded-2xl border border-separator bg-background p-3 shadow-xl"
                onMouseEnter={cancelHoverClose}
                onMouseLeave={() => {
                  if (lockedKey !== group.objectId) {
                    scheduleHoverClose();
                  }
                }}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    {group.threads.length === 1 ? 'Comment' : `${group.threads.length} Comments`}
                  </span>
                  {lockedKey === group.objectId && (
                    <button
                      type="button"
                      aria-label="Close comment preview"
                      onClick={() => {
                        setLockedKey(null);
                        setActiveKey(null);
                        setReplyThreadId(null);
                      }}
                      className="cursor-pointer text-muted hover:text-foreground"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {error && <p className="mb-2 text-xs text-danger">{error}</p>}

                <div className="space-y-3 divide-y divide-separator">
                  {group.threads.map((thread) => (
                    <div key={thread.id} className="space-y-2 pt-2 first:pt-0">
                      <div className="flex items-start gap-2">
                        <Avatar
                          name={thread.author?.name || '?'}
                          src={thread.author?.avatarUrl || undefined}
                          color={colorFor(thread.author?.name || '')}
                          size="sm"
                          variant="soft"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">{thread.author?.name}</p>
                          <p className="whitespace-pre-wrap text-xs text-foreground/90">
                            {thread.content}
                          </p>
                        </div>
                      </div>

                      {thread.replies?.length > 0 && (
                        <div className="space-y-1.5 border-l-2 border-separator pl-2.5">
                          {thread.replies.map((reply) => (
                            <div key={reply.id}>
                              <span className="text-[11px] font-semibold">{reply.author?.name}: </span>
                              <span className="whitespace-pre-wrap text-[11px] text-foreground/85">
                                {reply.content}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {canComment && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setLockedKey(group.objectId);
                                setReplyThreadId(replyThreadId === thread.id ? null : thread.id);
                                setReplyText('');
                              }}
                              className="cursor-pointer text-[11px] font-medium text-accent hover:underline"
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolve(thread.id)}
                              className="flex cursor-pointer items-center gap-1 text-[11px] text-muted hover:text-foreground"
                            >
                              <CheckCircle2 className="size-3" aria-hidden="true" />
                              Resolve
                            </button>
                          </div>

                          {replyThreadId === thread.id && (
                            <form
                              onSubmit={(e) => handleSendReply(e, thread.id)}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                autoFocus
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write a reply…"
                                className="min-w-0 flex-1 rounded-lg border border-separator bg-background px-2.5 py-1.5 text-xs outline-none focus:border-accent"
                              />
                              <Button
                                isIconOnly
                                size="sm"
                                type="submit"
                                variant="primary"
                                aria-label="Send reply"
                                isDisabled={replying || !replyText.trim()}
                              >
                                {replying ? <Spinner size="sm" /> : <Send className="size-3.5" />}
                              </Button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* New comment composer placed at clicked board/object coordinate */}
      {composer && canComment && (
        <div
          className="pointer-events-auto absolute left-0 top-0 z-40"
          style={{
            transform: `translate3d(${composer.x * viewport.scale + viewport.x}px, ${
              composer.y * viewport.scale + viewport.y
            }px, 0)`,
          }}
        >
          <div className="-translate-x-1/2 -translate-y-1/2 flex size-6 items-center justify-center rounded-full border-2 border-white bg-accent text-white shadow-md">
            <MessageSquare className="size-3" aria-hidden="true" />
          </div>

          <form
            onSubmit={handleCreatePinComment}
            className="mt-2 w-72 space-y-2 rounded-2xl border border-separator bg-background p-3 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                {composer.isFreePin ? 'Add comment here' : 'Comment on object'}
              </span>
              <button
                type="button"
                aria-label="Cancel comment"
                onClick={() => {
                  setNewText('');
                  setError('');
                  onCloseComposer?.();
                }}
                className="cursor-pointer text-muted hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            {error && <p className="text-xs text-danger">{error}</p>}

            <textarea
              autoFocus
              rows={2}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setNewText('');
                  onCloseComposer?.();
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  handleCreatePinComment(e);
                }
              }}
              placeholder="Write a comment…"
              className="w-full resize-none rounded-xl border border-separator bg-background px-2.5 py-1.5 text-xs outline-none focus:border-accent"
            />

            <div className="flex justify-end gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onPress={() => {
                  setNewText('');
                  onCloseComposer?.();
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                type="submit"
                variant="primary"
                isDisabled={submitting || !newText.trim()}
              >
                {submitting ? <Spinner size="sm" /> : <Send className="size-3.5" />}
                Post
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
