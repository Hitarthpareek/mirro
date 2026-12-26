import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Spinner } from '@heroui/react';
import { Group, ShieldAlert, Sparkles, Undo2, Workflow, X } from 'lucide-react';
import { aiApi } from '../../api/aiApi';
import { useNotificationsStore } from '../../store/useNotificationsStore';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';

const JOB_LABELS = {
  SUMMARIZE: 'Summary',
  CLUSTER_STICKIES: 'Cluster stickies',
  GENERATE_DIAGRAM: 'Text to diagram',
  CRITIQUE: 'System design critique',
};

const STATUS_COLORS = {
  QUEUED: 'default',
  PROCESSING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  CANCELLED: 'default',
};

export function AiPanel({
  boardId,
  canEdit,
  isOpen,
  onClose,
  onApplyPlan,
  onCommentsCreated,
  getViewportCenter,
}) {
  const aiJobEvents = useNotificationsStore((s) => s.aiJobEvents);

  const [fetchedJobs, setFetchedJobs] = useState([]);
  const [localOverrides, setLocalOverrides] = useState({});
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyJobId, setBusyJobId] = useState(null);
  const [error, setError] = useState('');
  const appliedIdsRef = useRef(new Set());
  const refreshedCritiqueIdsRef = useRef(new Set());

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    aiApi
      .listJobs(boardId)
      .then((json) => {
        if (!active) return;
        const list = json.data.jobs || [];
        setFetchedJobs(list);
        for (const job of list) {
          if (job.appliedAt) appliedIdsRef.current.add(job.id);
        }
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

  // Derive live job list by merging fetched jobs + SSE events + local mutation responses
  const jobs = useMemo(() => {
    const map = new Map();
    for (const job of fetchedJobs) map.set(job.id, job);
    for (const job of Object.values(aiJobEvents)) {
      if (job.boardId === boardId) map.set(job.id, job);
    }
    for (const job of Object.values(localOverrides)) {
      if (job.boardId === boardId) {
        const existing = map.get(job.id);
        if (!existing || new Date(job.updatedAt) >= new Date(existing.updatedAt)) {
          map.set(job.id, job);
        }
      }
    }
    return [...map.values()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [aiJobEvents, boardId, fetchedJobs, localOverrides]);

  // Auto-apply newly completed plans ONCE inside a single tracked LOCAL_ORIGIN transaction
  // and refresh comment pins immediately when a CRITIQUE job completes.
  useEffect(() => {
    if (!canEdit) return;

    for (const job of jobs) {
      if (
        job.type === 'CRITIQUE' &&
        job.status === 'COMPLETED' &&
        !refreshedCritiqueIdsRef.current.has(job.id)
      ) {
        refreshedCritiqueIdsRef.current.add(job.id);
        onCommentsCreated?.();
        continue;
      }

      if (
        job.status === 'COMPLETED' &&
        !job.appliedAt &&
        !job.undoneAt &&
        job.result?.plan &&
        !appliedIdsRef.current.has(job.id)
      ) {
        appliedIdsRef.current.add(job.id);
        const appliedMeta = onApplyPlan?.(job.result.plan);
        if (appliedMeta) {
          aiApi
            .markApplied(boardId, job.id, appliedMeta)
            .then((json) => {
              const updated = json.data.job;
              setLocalOverrides((prev) => ({ ...prev, [updated.id]: updated }));
            })
            .catch((err) => {
              setError(err.message);
            });
        }
      }
    }
  }, [boardId, canEdit, jobs, onApplyPlan, onCommentsCreated]);

  async function runJob(type, customPrompt = '') {
    if (!canEdit) return;
    setError('');
    setSubmitting(true);
    try {
      const json = await aiApi.createJob(boardId, {
        type,
        prompt: customPrompt,
        viewportCenter: getViewportCenter?.() || null,
      });
      const created = json.data.job;
      setLocalOverrides((prev) => ({ ...prev, [created.id]: created }));
      if (type === 'GENERATE_DIAGRAM') setPrompt('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUndoJob(jobId) {
    setError('');
    setBusyJobId(jobId);
    try {
      const json = await aiApi.undoJob(boardId, jobId);
      const updated = json.data.job;
      setLocalOverrides((prev) => ({ ...prev, [updated.id]: updated }));
      if (updated.type === 'CRITIQUE') {
        onCommentsCreated?.();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyJobId(null);
    }
  }

  if (!isOpen) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-separator bg-background shadow-lg sm:top-13">
      <div className="flex items-center justify-between border-b border-separator px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-semibold">AI Facilitator</h2>
        </div>
        <Button isIconOnly size="sm" variant="ghost" aria-label="Close AI panel" onPress={onClose}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-4 overflow-y-auto p-4">
        {error && <AlertMessage status="danger" title={error} role="alert" />}

        {canEdit ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="secondary"
                isDisabled={submitting}
                onPress={() => runJob('SUMMARIZE')}
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Summarize
              </Button>

              <Button
                size="sm"
                variant="secondary"
                isDisabled={submitting}
                onPress={() => runJob('CLUSTER_STICKIES')}
              >
                <Group className="size-4" aria-hidden="true" />
                Cluster
              </Button>
            </div>

            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              isDisabled={submitting}
              onPress={() => runJob('CRITIQUE', prompt.trim())}
            >
              <ShieldAlert className="size-4 text-warning" aria-hidden="true" />
              Critique my system design
            </Button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!prompt.trim()) return;
                runJob('GENERATE_DIAGRAM', prompt.trim());
              }}
              className="space-y-2 rounded-2xl border border-separator p-3"
            >
              <label className="flex items-center gap-1.5 text-xs font-medium">
                <Workflow className="size-3.5 text-accent" aria-hidden="true" />
                Text to diagram
              </label>
              <textarea
                rows={3}
                value={prompt}
                disabled={submitting}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe a workflow or architecture (e.g. User signs up -> verifies email -> creates board)..."
                className="w-full resize-none rounded-xl border border-separator bg-background px-2.5 py-2 text-xs outline-none focus:border-accent"
              />
              <Button
                size="sm"
                type="submit"
                variant="primary"
                className="w-full"
                isDisabled={submitting || !prompt.trim()}
              >
                {submitting ? <Spinner size="sm" /> : <Workflow className="size-4" aria-hidden="true" />}
                Generate diagram
              </Button>
            </form>
          </div>
        ) : (
          <AlertMessage
            status="warning"
            title="Read-only"
            description="Only board owners and editors can run or undo AI jobs."
          />
        )}

        <div className="space-y-2 border-t border-separator pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Recent jobs</h3>

          {loading ? (
            <div className="flex justify-center py-6">
              <Spinner size="sm" />
            </div>
          ) : jobs.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">No AI jobs run on this board yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {jobs.map((job) => {
                const isRunning = job.status === 'QUEUED' || job.status === 'PROCESSING';
                const canUndoFallback =
                  canEdit && job.status === 'COMPLETED' && Boolean(job.appliedAt) && !job.undoneAt;

                return (
                  <li key={job.id} className="space-y-2 rounded-2xl border border-separator p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {JOB_LABELS[job.type] || job.type}
                      </span>
                      <StatusChip color={STATUS_COLORS[job.status] || 'default'} size="sm">
                        {job.undoneAt ? 'Undone' : job.status}
                      </StatusChip>
                    </div>

                    {isRunning && (
                      <div className="space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
                          <div
                            className="h-full rounded-full bg-accent transition-all duration-300"
                            style={{ width: `${Math.max(5, job.progress || 0)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-muted">{job.progress || 0}%</p>
                      </div>
                    )}

                    {job.result?.summary && (
                      <p className="text-xs text-muted">{job.result.summary}</p>
                    )}

                    {job.type === 'CRITIQUE' && typeof job.result?.commentsCreated === 'number' && !job.undoneAt && (
                      <p className="text-[11px] font-medium text-accent">
                        {job.result.commentsCreated} comment{' '}
                        {job.result.commentsCreated === 1 ? 'pin' : 'pins'} added to the board
                      </p>
                    )}

                    {job.error && <p className="text-xs text-danger">{job.error}</p>}

                    {canUndoFallback && (
                      <Button
                        size="sm"
                        variant="ghost"
                        isDisabled={busyJobId === job.id}
                        onPress={() => handleUndoJob(job.id)}
                      >
                        {busyJobId === job.id ? (
                          <Spinner size="sm" />
                        ) : (
                          <Undo2 className="size-3.5" aria-hidden="true" />
                        )}
                        Undo AI job
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
