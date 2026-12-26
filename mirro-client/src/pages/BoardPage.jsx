import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Spinner } from '@heroui/react';
import { ArrowLeft, Download, History, LayoutTemplate, MessageSquare, Share2, Sparkles } from 'lucide-react';
import { boardsApi } from '../api/boardsApi';
import { commentsApi } from '../api/commentsApi';
import { AlertMessage } from '../ui/form/AlertMessage';
import { StatusChip } from '../ui/StatusChip';
import { ROLE_META } from '../components/boards/roleMeta';
import { ShareBoardModal } from '../components/board/ShareBoardModal';
import { VersionHistoryModal } from '../components/board/VersionHistoryModal';
import { ExportBoardModal } from '../components/board/ExportBoardModal';
import { TemplatesModal } from '../components/board/TemplatesModal';
import { VoiceStickyModal } from '../components/board/VoiceStickyModal';
import { BoardCanvas } from '../components/board/BoardCanvas';
import { PresenceAvatars } from '../components/board/PresenceAvatars';
import { CommentsPanel } from '../components/board/CommentsPanel';
import { AiPanel } from '../components/board/AiPanel';
import { NotificationsBell } from '../components/shared/NotificationsBell';

function getSyncChip(realtime) {
  if (!realtime.isOnline || realtime.status === 'disconnected') {
    return realtime.localSynced
      ? { color: 'warning', label: 'Offline (saved locally)' }
      : { color: 'danger', label: 'Offline' };
  }
  if (realtime.synced && realtime.unsyncedChanges === 0) {
    return { color: 'success', label: 'Synced' };
  }
  return { color: 'warning', label: 'Syncing…' };
}

export function BoardPage() {
  const { boardId } = useParams();
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [threads, setThreads] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const canvasActionsRef = useRef(null);
  const [realtime, setRealtime] = useState({
    status: 'connecting',
    synced: false,
    localSynced: false,
    unsyncedChanges: 0,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  });
  const [peers, setPeers] = useState([]);

  useEffect(() => {
    let active = true;

    boardsApi
      .getById(boardId)
      .then((json) => {
        if (!active) return;
        setBoard(json.data.board);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        setBoard(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [boardId]);

  const loadThreads = useCallback(() => {
    commentsApi
      .list(boardId, { includeResolved: false })
      .then((json) => {
        setThreads(json.data.threads || []);
      })
      .catch(() => {
        // Non-fatal: canvas still works if comments fail to load
      });
  }, [boardId]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  const handleConnectionChange = useCallback((patch) => {
    setRealtime((prev) => ({ ...prev, ...patch }));
  }, []);

  const handlePeersChange = useCallback((nextPeers) => {
    setPeers(nextPeers);
  }, []);

  const handleSelectionChange = useCallback((ids) => {
    setSelectedIds(ids);
  }, []);

  const handleActionsReady = useCallback((actions) => {
    canvasActionsRef.current = actions;
  }, []);

  const handleApplyAiPlan = useCallback((plan) => {
    return canvasActionsRef.current?.applyPlan(plan) || null;
  }, []);

  const getViewportCenter = useCallback(() => {
    return canvasActionsRef.current?.getViewportCenter() || null;
  }, []);

  const handleInsertTemplate = useCallback((templateId) => {
    return canvasActionsRef.current?.insertTemplate(templateId) || null;
  }, []);

  const handleInsertVoiceStickies = useCallback((texts, color) => {
    return canvasActionsRef.current?.insertStickies(texts, color) || null;
  }, []);

  const handleExportBoard = useCallback((options) => {
    if (!canvasActionsRef.current?.exportBoard) {
      throw new Error('Canvas is still loading. Please try again.');
    }
    return canvasActionsRef.current.exportBoard(options);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !board) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md space-y-4">
          <AlertMessage
            status="danger"
            title="Unable to open board"
            description={error || 'Board not found.'}
            role="alert"
          />
          <Link to="/boards" className="block">
            <Button variant="primary" className="w-full">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to boards
            </Button>
          </Link>
        </div>
      </main>
    );
  }

  const roleInfo = ROLE_META[board.role] || ROLE_META.VIEWER;
  const isOwner = board.role === 'OWNER';
  const canEdit = board.role === 'OWNER' || board.role === 'EDITOR';
  const syncChip = getSyncChip(realtime);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-separator bg-background px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/boards">
            <Button isIconOnly variant="ghost" size="sm" aria-label="Back to boards">
              <ArrowLeft className="size-4.5" aria-hidden="true" />
            </Button>
          </Link>

          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-lg font-semibold sm:text-xl">{board.title}</h1>
            <StatusChip color={roleInfo.color} size="sm" className="shrink-0">
              {roleInfo.label}
            </StatusChip>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <PresenceAvatars peers={peers} />

          <StatusChip color={syncChip.color} size="sm" className="hidden sm:inline-flex">
            {syncChip.label}
          </StatusChip>

          <NotificationsBell />

          {canEdit && (
            <Button
              variant="tertiary"
              size="sm"
              onPress={() => setTemplatesOpen(true)}
              aria-label="Templates"
            >
              <LayoutTemplate className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Templates</span>
            </Button>
          )}

          <Button
            variant="tertiary"
            size="sm"
            onPress={() => setExportOpen(true)}
            aria-label="Export board"
          >
            <Download className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">Export</span>
          </Button>

          <Button
            variant="tertiary"
            size="sm"
            onPress={() => setHistoryOpen(true)}
            aria-label="Version history"
          >
            <History className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">History</span>
          </Button>

          <Button
            variant={aiOpen ? 'secondary' : 'tertiary'}
            size="sm"
            onPress={() => {
              setCommentsOpen(false);
              setAiOpen((open) => !open);
            }}
          >
            <Sparkles className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">AI</span>
          </Button>

          <Button
            variant={commentsOpen ? 'secondary' : 'tertiary'}
            size="sm"
            onPress={() => {
              setAiOpen(false);
              setCommentsOpen((open) => !open);
            }}
          >
            <MessageSquare className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">Comments</span>
          </Button>

          <Button variant="primary" size="sm" onPress={() => setShareOpen(true)}>
            <Share2 className="size-4" aria-hidden="true" />
            Share
          </Button>
        </div>
      </header>

      <BoardCanvas
        boardId={board.id}
        role={board.role}
        threads={threads}
        onThreadsChanged={loadThreads}
        onConnectionChange={handleConnectionChange}
        onPeersChange={handlePeersChange}
        onSelectionChange={handleSelectionChange}
        onActionsReady={handleActionsReady}
        onOpenVoice={() => setVoiceOpen(true)}
      />

      {aiOpen && (
        <AiPanel
          boardId={board.id}
          canEdit={canEdit}
          isOpen={aiOpen}
          onClose={() => setAiOpen(false)}
          onApplyPlan={handleApplyAiPlan}
          onCommentsCreated={loadThreads}
          getViewportCenter={getViewportCenter}
        />
      )}

      {commentsOpen && (
        <CommentsPanel
          boardId={board.id}
          role={board.role}
          selectedObjectId={selectedIds.length === 1 ? selectedIds[0] : null}
          onThreadsChanged={loadThreads}
          isOpen={commentsOpen}
          onClose={() => setCommentsOpen(false)}
        />
      )}

      {shareOpen && (
        <ShareBoardModal
          key={board.id}
          boardId={board.id}
          boardTitle={board.title}
          isOwner={isOwner}
          isOpen={shareOpen}
          onOpenChange={setShareOpen}
        />
      )}

      {historyOpen && (
        <VersionHistoryModal
          key={`history-${board.id}`}
          boardId={board.id}
          boardTitle={board.title}
          canEdit={canEdit}
          isOpen={historyOpen}
          onOpenChange={setHistoryOpen}
        />
      )}

      {exportOpen && (
        <ExportBoardModal
          key={`export-${board.id}`}
          boardTitle={board.title}
          isOpen={exportOpen}
          onOpenChange={setExportOpen}
          onExport={handleExportBoard}
        />
      )}

      {templatesOpen && canEdit && (
        <TemplatesModal
          key={`templates-${board.id}`}
          isOpen={templatesOpen}
          onOpenChange={setTemplatesOpen}
          onInsertTemplate={handleInsertTemplate}
        />
      )}

      {voiceOpen && canEdit && (
        <VoiceStickyModal
          key={`voice-${board.id}`}
          isOpen={voiceOpen}
          onOpenChange={setVoiceOpen}
          onInsertStickies={handleInsertVoiceStickies}
        />
      )}
    </div>
  );
}
