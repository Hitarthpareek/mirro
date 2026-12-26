import { memo } from 'react';
import { Button } from '@heroui/react';
import {
  ArrowUpRight,
  Circle,
  Frame,
  Hand,
  Lock,
  MessageSquarePlus,
  Mic,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { StatusChip } from '../../ui/StatusChip';

const SHAPE_TOOLS = [
  { type: 'sticky', label: 'Sticky', icon: StickyNote },
  { type: 'rect', label: 'Rect', icon: Square },
  { type: 'ellipse', label: 'Ellipse', icon: Circle },
  { type: 'text', label: 'Text', icon: Type },
  { type: 'connector', label: 'Arrow', icon: ArrowUpRight },
  { type: 'frame', label: 'Frame', icon: Frame },
];

export const BoardToolbar = memo(function BoardToolbar({
  tool,
  onToolChange,
  isReadOnly,
  canComment = false,
  isReady,
  selectedCount,
  canUndo,
  canRedo,
  zoomPercent,
  onAddShape,
  onOpenVoice,
  onDeleteSelected,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onResetView,
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-3">
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-separator bg-background/95 p-1.5 shadow-md">
        {isReadOnly && (
          <StatusChip color="warning" size="sm" icon={Lock} className="mr-1">
            Read-only
          </StatusChip>
        )}

        {!isReadOnly && (
          <>
            <Button
              isIconOnly
              size="sm"
              variant={tool === 'select' ? 'primary' : 'ghost'}
              aria-label="Select tool"
              title="Select (V)"
              onPress={() => onToolChange('select')}
            >
              <MousePointer2 className="size-4" aria-hidden="true" />
            </Button>
            <Button
              isIconOnly
              size="sm"
              variant={tool === 'pan' ? 'primary' : 'ghost'}
              aria-label="Pan tool"
              title="Pan (H or hold Space)"
              onPress={() => onToolChange('pan')}
            >
              <Hand className="size-4" aria-hidden="true" />
            </Button>
            <div className="mx-1 h-5 w-px bg-separator" aria-hidden="true" />
          </>
        )}

        {SHAPE_TOOLS.map(({ type, label, icon: Icon }) => (
          <Button
            key={type}
            size="sm"
            variant="ghost"
            isDisabled={isReadOnly || !isReady}
            onPress={() => onAddShape(type)}
            aria-label={`Add ${label}`}
            title={`Add ${label}`}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">{label}</span>
          </Button>
        ))}

        {!isReadOnly && (
          <Button
            size="sm"
            variant="ghost"
            isDisabled={!isReady}
            onPress={onOpenVoice}
            aria-label="Voice to sticky notes"
            title="Dictate sticky notes"
          >
            <Mic className="size-4" aria-hidden="true" />
            <span className="hidden lg:inline">Voice</span>
          </Button>
        )}

        {!isReadOnly && (
          <>
            <div className="mx-1 h-5 w-px bg-separator" aria-hidden="true" />
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              onPress={onUndo}
            >
              <Undo2 className="size-4" aria-hidden="true" />
            </Button>
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              isDisabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              onPress={onRedo}
            >
              <Redo2 className="size-4" aria-hidden="true" />
            </Button>
            {selectedCount > 0 && (
              <Button
                size="sm"
                variant="danger"
                aria-label="Delete selected"
                title="Delete (Del)"
                onPress={onDeleteSelected}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                <span className="text-xs">{selectedCount}</span>
              </Button>
            )}
          </>
        )}

        {canComment && (
          <>
            <div className="mx-1 h-5 w-px bg-separator" aria-hidden="true" />
            <Button
              size="sm"
              variant={tool === 'comment' ? 'primary' : 'ghost'}
              aria-label="Comment tool"
              title="Add comment pin (C)"
              onPress={() => onToolChange(tool === 'comment' ? (isReadOnly ? 'pan' : 'select') : 'comment')}
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Comment</span>
            </Button>
          </>
        )}

        <div className="mx-1 h-5 w-px bg-separator" aria-hidden="true" />

        <Button isIconOnly size="sm" variant="ghost" aria-label="Zoom out" onPress={onZoomOut}>
          <Minus className="size-4" aria-hidden="true" />
        </Button>
        <span className="w-11 text-center text-xs font-medium tabular-nums text-muted">
          {zoomPercent}%
        </span>
        <Button isIconOnly size="sm" variant="ghost" aria-label="Zoom in" onPress={onZoomIn}>
          <Plus className="size-4" aria-hidden="true" />
        </Button>
        <Button isIconOnly size="sm" variant="ghost" aria-label="Reset view" onPress={onResetView}>
          <RotateCcw className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
});
