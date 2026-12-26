import { useCallback, useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { authApi, getAccessToken } from '../../api/authApi';
import { useAuthStore } from '../../store/useAuthStore';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { BoardToolbar } from './BoardToolbar';
import { RemoteCursors } from './RemoteCursors';
import { CommentPinsOverlay } from './CommentPinsOverlay';
import { formatPinObjectId, parsePinObjectId } from './canvas/commentPins';
import {
  DRAG_CLICK_THRESHOLD,
  LOCAL_ORIGIN,
  MAX_SCALE,
  MIN_BOX_SIZE,
  MIN_SCALE,
  ZOOM_STEP,
} from './canvas/constants';
import {
  getDataWorldBox,
  getNodeWorldBox,
  getObjectsBounds,
  getViewportWorldRect,
  normalizeRect,
  rectsIntersect,
} from './canvas/geometry';
import { createOfflinePersistence } from './canvas/offlineCache';
import { applyAiPlanToYDoc } from './canvas/applyAiPlan';
import { exportBoardAsPdf, exportBoardAsPng, exportBoardAsSvg } from './canvas/exportBoard';
import { insertTemplateToYDoc } from './canvas/templates';
import {
  CURSOR_THROTTLE_MS,
  createThrottle,
  cursorColorFor,
  getRemotePeers,
} from './canvas/presence';
import {
  createObjectYMap,
  getViewportCenterWorld,
  readObjectFromYMap,
} from './canvas/objectDefaults';
import {
  applyLodVisibility,
  createKonvaNode,
  extractTransformPatch,
  nodeToTopLeft,
  setNodeTextVisible,
  updateKonvaNode,
} from './canvas/konvaShapes';

function resolveWsUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  if (import.meta.env.DEV) return 'ws://localhost:3000/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

const WS_URL = resolveWsUrl();
const CULL_PADDING_PX = 180;
const LOD_TEXT_MIN_SCALE = 0.35;

function clampScale(value) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

function getCommentedObjectIds(threads) {
  const ids = new Set();
  for (const thread of threads || []) {
    if (!thread.objectId || thread.resolvedAt) continue;
    if (parsePinObjectId(thread.objectId)) continue;
    ids.add(thread.objectId);
  }
  return ids;
}

export function BoardCanvas({
  boardId,
  role,
  threads = [],
  onThreadsChanged,
  onConnectionChange,
  onPeersChange,
  onSelectionChange,
  onActionsReady,
  onOpenVoice,
}) {
  const isReadOnly = role !== 'OWNER' && role !== 'EDITOR';
  const canComment = role === 'OWNER' || role === 'EDITOR' || role === 'COMMENTER';
  const currentUser = useAuthStore((s) => s.user);
  const currentUserId = currentUser?.id || null;

  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const layerRef = useRef(null);
  const activeLayerRef = useRef(null);
  const overlayLayerRef = useRef(null);
  const nodesMapRef = useRef(null);
  const dataBoxesRef = useRef(new Map());
  const transformerRef = useRef(null);
  const readOnlySelectionGroupRef = useRef(null);
  const canCommentRef = useRef(canComment);
  const threadsRef = useRef(threads);
  const ydocRef = useRef(null);
  const yObjectsRef = useRef(null);
  const undoManagerRef = useRef(null);
  const awarenessRef = useRef(null);
  const selectedIdsRef = useRef(new Set());
  const isReadOnlyRef = useRef(isReadOnly);
  const toolRef = useRef(isReadOnly ? 'pan' : 'select');
  const spacePressedRef = useRef(false);
  const onConnectionChangeRef = useRef(onConnectionChange);
  const onPeersChangeRef = useRef(onPeersChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onActionsReadyRef = useRef(onActionsReady);
  const lastPeersSignatureRef = useRef('');
  const lastCommentBoxesSigRef = useRef('');
  const currentUserRef = useRef(currentUser);
  const viewportRafRef = useRef(null);
  const pendingForceDrawRef = useRef(false);
  const panOverlayRef = useRef(null);
  const panBasePosRef = useRef({ x: 0, y: 0 });
  const lodTextVisibleRef = useRef(true);
  const skipReactViewportRef = useRef(false);

  const [tool, setTool] = useState(isReadOnly ? 'pan' : 'select');
  const [localSynced, setLocalSynced] = useState(false);
  const [serverSynced, setServerSynced] = useState(false);
  const [authError, setAuthError] = useState('');
  const [zoomPercent, setZoomPercent] = useState(100);
  const [selectedCount, setSelectedCount] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [editing, setEditing] = useState(null);
  const [remotePeers, setRemotePeers] = useState([]);
  const [viewport, setViewport] = useState({ x: 0, y: 0, scale: 1 });
  const [objectBoxes, setObjectBoxes] = useState({});
  const [commentComposer, setCommentComposer] = useState(null);

  useEffect(() => {
    onConnectionChangeRef.current = onConnectionChange;
  }, [onConnectionChange]);

  useEffect(() => {
    onPeersChangeRef.current = onPeersChange;
  }, [onPeersChange]);

  useEffect(() => {
    onSelectionChangeRef.current = onSelectionChange;
  }, [onSelectionChange]);

  useEffect(() => {
    onActionsReadyRef.current = onActionsReady;
  }, [onActionsReady]);

  useEffect(() => {
    canCommentRef.current = canComment;
  }, [canComment]);

  const syncCommentedObjectBoxes = useCallback(() => {
    const commentedIds = getCommentedObjectIds(threadsRef.current);
    const dataBoxes = dataBoxesRef.current;
    const next = {};
    let sig = '';

    for (const id of commentedIds) {
      const box = dataBoxes.get(id);
      if (!box) continue;
      next[id] = box;
      sig += `${id}:${box.x},${box.y},${box.width},${box.height}|`;
    }

    if (sig !== lastCommentBoxesSigRef.current) {
      lastCommentBoxesSigRef.current = sig;
      setObjectBoxes(next);
    }
  }, []);

  useEffect(() => {
    threadsRef.current = threads;
    syncCommentedObjectBoxes();
  }, [syncCommentedObjectBoxes, threads]);

  useEffect(() => {
    currentUserRef.current = currentUser;
    if (awarenessRef.current && currentUser) {
      awarenessRef.current.setLocalStateField('user', {
        id: currentUser.id,
        name: currentUser.name,
        avatarUrl: currentUser.avatarUrl || null,
        color: cursorColorFor(currentUser.id || currentUser.name),
      });
    }
  }, [currentUser]);

  useEffect(() => {
    isReadOnlyRef.current = isReadOnly;
  }, [isReadOnly]);

  const applyViewportCulling = useCallback(({ forceDraw = false } = {}) => {
    const stage = stageRef.current;
    const objectLayer = layerRef.current;
    const nodesMap = nodesMapRef.current;
    if (!stage || !objectLayer || !nodesMap) return;

    const viewRect = getViewportWorldRect(stage, CULL_PADDING_PX);
    const dataBoxes = dataBoxesRef.current;
    const selectedIds = selectedIdsRef.current;
    const nextShowText = (stage.scaleX() || 1) >= LOD_TEXT_MIN_SCALE;
    let visibilityChanged = false;

    if (nextShowText !== lodTextVisibleRef.current) {
      lodTextVisibleRef.current = nextShowText;
      applyLodVisibility(nodesMap, nextShowText);
      visibilityChanged = true;
    }

    for (const [id, node] of nodesMap.entries()) {
      const data = node.getAttr('objectData');
      // Hide standalone text nodes when zoomed far out in LOD mode
      const hiddenByLod = !nextShowText && data?.type === 'text' && !data?.bgFill;
      // Keep active/selected nodes visible so Transformer and drag never lose handles
      const shouldShow =
        selectedIds.has(id) ||
        node.getLayer() !== objectLayer ||
        (!hiddenByLod &&
          (!dataBoxes.has(id) || rectsIntersect(viewRect, dataBoxes.get(id))));

      if (node.visible() !== shouldShow) {
        node.visible(shouldShow);
        visibilityChanged = true;
      }
    }

    if (visibilityChanged || forceDraw) {
      objectLayer.batchDraw();
      if (forceDraw) {
        activeLayerRef.current?.batchDraw();
        overlayLayerRef.current?.batchDraw();
      }
    }
  }, []);

  const scheduleViewportSync = useCallback(
    ({ forceDraw = false, updateZoom = false, skipReact = false } = {}) => {
      if (forceDraw) pendingForceDrawRef.current = true;
      if (skipReact) skipReactViewportRef.current = true;
      else skipReactViewportRef.current = false;

      if (viewportRafRef.current !== null) return;

      viewportRafRef.current = requestAnimationFrame(() => {
        viewportRafRef.current = null;
        const stage = stageRef.current;
        if (!stage) return;

        const shouldForce = pendingForceDrawRef.current;
        const shouldSkipReact = skipReactViewportRef.current;
        pendingForceDrawRef.current = false;
        skipReactViewportRef.current = false;

        applyViewportCulling({ forceDraw: shouldForce });

        if (shouldSkipReact) {
          // Shift cursor & comment pin overlay via GPU transform with ZERO React re-renders during pan
          if (panOverlayRef.current) {
            const dx = stage.x() - panBasePosRef.current.x;
            const dy = stage.y() - panBasePosRef.current.y;
            panOverlayRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
          }
          return;
        }

        if (panOverlayRef.current) {
          panOverlayRef.current.style.transform = '';
        }
        const nextScale = stage.scaleX() || 1;
        setViewport({ x: stage.x(), y: stage.y(), scale: nextScale });
        if (updateZoom) {
          setZoomPercent(Math.round(nextScale * 100));
        }
      });
    },
    [applyViewportCulling]
  );

  const fitToBounds = useCallback(
    (bounds) => {
      const stage = stageRef.current;
      if (!stage || !bounds || bounds.width <= 0 || bounds.height <= 0) return;

      const padding = 48;
      const availW = Math.max(200, stage.width() - padding * 2);
      const availH = Math.max(200, stage.height() - padding * 2);
      const nextScale = clampScale(Math.min(1, availW / bounds.width, availH / bounds.height));

      const centerX = bounds.x + bounds.width / 2;
      const centerY = bounds.y + bounds.height / 2;

      stage.scale({ x: nextScale, y: nextScale });
      stage.position({
        x: stage.width() / 2 - centerX * nextScale,
        y: stage.height() / 2 - centerY * nextScale,
      });
      scheduleViewportSync({ forceDraw: true, updateZoom: true });
    },
    [scheduleViewportSync]
  );

  const applyStageMode = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (toolRef.current === 'comment' && canCommentRef.current && !spacePressedRef.current) {
      stage.draggable(false);
      stage.container().style.cursor = 'crosshair';
      return;
    }
    const panActive = isReadOnlyRef.current || toolRef.current === 'pan' || spacePressedRef.current;
    stage.draggable(panActive);
    stage.container().style.cursor = panActive ? 'grab' : 'default';
  }, []);

  const syncSelectionVisuals = useCallback(() => {
    const transformer = transformerRef.current;
    const nodesMap = nodesMapRef.current;
    if (!transformer || !nodesMap) return;

    const selectedNodes = [];
    for (const id of selectedIdsRef.current) {
      const node = nodesMap.get(id);
      if (node) {
        if (!node.visible()) node.visible(true);
        selectedNodes.push(node);
      } else {
        selectedIdsRef.current.delete(id);
      }
    }

    transformer.nodes(isReadOnlyRef.current ? [] : selectedNodes);

    const roGroup = readOnlySelectionGroupRef.current;
    const objectLayer = layerRef.current;
    if (roGroup && objectLayer) {
      roGroup.destroyChildren();
      if (isReadOnlyRef.current) {
        for (const node of selectedNodes) {
          const box = getNodeWorldBox(node, objectLayer);
          roGroup.add(
            new Konva.Rect({
              x: box.x - 2,
              y: box.y - 2,
              width: box.width + 4,
              height: box.height + 4,
              stroke: '#2563eb',
              strokeWidth: 2,
              cornerRadius: 6,
              listening: false,
              perfectDrawEnabled: false,
              shadowForStrokeEnabled: false,
            })
          );
        }
      }
    }

    transformer.getLayer()?.batchDraw();
    setSelectedCount(selectedIdsRef.current.size);

    if (awarenessRef.current) {
      awarenessRef.current.setLocalStateField('selectedIds', [...selectedIdsRef.current]);
    }
    onSelectionChangeRef.current?.([...selectedIdsRef.current]);
  }, []);

  const clearSelection = useCallback(() => {
    if (selectedIdsRef.current.size === 0) return;
    selectedIdsRef.current.clear();
    syncSelectionVisuals();
  }, [syncSelectionVisuals]);

  const handleToolChange = useCallback(
    (nextTool, { keepComposer = false } = {}) => {
      let resolved = nextTool;
      if (nextTool === 'comment' && !canCommentRef.current) {
        resolved = isReadOnlyRef.current ? 'pan' : 'select';
      } else if (nextTool !== 'comment' && isReadOnlyRef.current) {
        resolved = 'pan';
      }
      toolRef.current = resolved;
      setTool(resolved);
      if (resolved !== 'comment' && !keepComposer) {
        setCommentComposer(null);
      }
      if (resolved === 'pan') {
        clearSelection();
      }
      applyStageMode();
    },
    [applyStageMode, clearSelection]
  );

  const deleteSelected = useCallback(() => {
    if (isReadOnlyRef.current || !ydocRef.current || !yObjectsRef.current) return;
    const ids = [...selectedIdsRef.current];
    if (ids.length === 0) return;

    ydocRef.current.transact(() => {
      for (const id of ids) {
        yObjectsRef.current.delete(id);
      }
    }, LOCAL_ORIGIN);

    selectedIdsRef.current.clear();
    syncSelectionVisuals();
  }, [syncSelectionVisuals]);

  const handleUndo = useCallback(() => {
    if (isReadOnlyRef.current || !undoManagerRef.current) return;
    undoManagerRef.current.undo();
  }, []);

  const handleRedo = useCallback(() => {
    if (isReadOnlyRef.current || !undoManagerRef.current) return;
    undoManagerRef.current.redo();
  }, []);

  useEffect(() => {
    toolRef.current = isReadOnly ? 'pan' : tool;
    applyStageMode();
  }, [applyStageMode, isReadOnly, tool]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Cap pixel ratio to 2x so 3x Retina displays don't draw 2.25x extra pixels per pan frame
    Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const stage = new Konva.Stage({
      container,
      width: container.clientWidth || window.innerWidth,
      height: container.clientHeight || window.innerHeight - 60,
      draggable: isReadOnlyRef.current || toolRef.current === 'pan',
    });
    stage.container().style.cursor = stage.draggable() ? 'grab' : 'default';
    stageRef.current = stage;

    const objectLayer = new Konva.Layer();
    // Separate active drag layer so dragging 1 shape never repaints 2,000 static shapes
    const activeLayer = new Konva.Layer();
    const overlayLayer = new Konva.Layer();
    stage.add(objectLayer);
    stage.add(activeLayer);
    stage.add(overlayLayer);
    layerRef.current = objectLayer;
    activeLayerRef.current = activeLayer;
    overlayLayerRef.current = overlayLayer;

    const remoteSelectionsGroup = new Konva.Group({ listening: false });
    const readOnlySelectionGroup = new Konva.Group({ listening: false });
    overlayLayer.add(remoteSelectionsGroup);
    overlayLayer.add(readOnlySelectionGroup);
    readOnlySelectionGroupRef.current = readOnlySelectionGroup;

    const transformer = new Konva.Transformer({
      rotateEnabled: false,
      keepRatio: false,
      borderStroke: '#2563eb',
      borderStrokeWidth: 1.5,
      anchorStroke: '#2563eb',
      anchorFill: '#ffffff',
      anchorSize: 8,
      anchorCornerRadius: 2,
      boundBoxFunc: (oldBox, newBox) => {
        const nodes = transformer.nodes();
        if (nodes.length === 1 && nodes[0].getAttr('objectType') === 'connector') {
          return newBox;
        }
        if (Math.abs(newBox.width) < MIN_BOX_SIZE || Math.abs(newBox.height) < MIN_BOX_SIZE) {
          return oldBox;
        }
        return newBox;
      },
    });
    overlayLayer.add(transformer);
    transformerRef.current = transformer;

    const marqueeRect = new Konva.Rect({
      visible: false,
      fill: 'rgba(37, 99, 235, 0.12)',
      stroke: '#2563eb',
      strokeWidth: 1,
      dash: [4, 4],
      listening: false,
      perfectDrawEnabled: false,
      shadowForStrokeEnabled: false,
    });
    overlayLayer.add(marqueeRect);

    const nodesMap = new Map();
    const dataBoxes = new Map();
    nodesMapRef.current = nodesMap;
    dataBoxesRef.current = dataBoxes;
    const selectedIds = selectedIdsRef.current;

    const ydoc = new Y.Doc();
    const yObjects = ydoc.getMap('objects');
    ydocRef.current = ydoc;
    yObjectsRef.current = yObjects;

    // Per-user UndoManager: tracks ONLY local edits (LOCAL_ORIGIN)
    const undoManager = new Y.UndoManager(yObjects, {
      trackedOrigins: new Set([LOCAL_ORIGIN]),
      captureTimeout: 400,
    });
    undoManagerRef.current = undoManager;

    const updateUndoState = () => {
      setCanUndo(undoManager.undoStack.length > 0);
      setCanRedo(undoManager.redoStack.length > 0);
    };
    undoManager.on('stack-item-added', updateUndoState);
    undoManager.on('stack-item-popped', updateUndoState);
    undoManager.on('stack-cleared', updateUndoState);
    updateUndoState();

    // Drag tracking state for smooth multi-select movement on activeLayer
    let dragAnchorStart = null;
    const groupDragStarts = new Map();

    const handleSelect = (id, { shiftKey = false } = {}) => {
      if (spacePressedRef.current) return;

      if (toolRef.current === 'comment' && canCommentRef.current) {
        const box = dataBoxes.get(id);
        if (box) {
          setCommentComposer({
            objectId: id,
            isFreePin: false,
            x: box.x + box.width,
            y: box.y,
          });
        }
        selectedIdsRef.current.clear();
        selectedIdsRef.current.add(id);
        syncSelectionVisuals();
        handleToolChange(isReadOnlyRef.current ? 'pan' : 'select', { keepComposer: true });
        return;
      }

      if (!isReadOnlyRef.current && toolRef.current === 'pan') return;

      const selected = selectedIdsRef.current;
      if (shiftKey) {
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
      } else if (!selected.has(id) || selected.size > 1) {
        selected.clear();
        selected.add(id);
      }

      syncSelectionVisuals();
    };

    const handleDragStart = (id, node) => {
      if (isReadOnlyRef.current) return;
      if (toolRef.current === 'pan' || spacePressedRef.current) {
        node.stopDrag();
        return;
      }

      if (!selectedIdsRef.current.has(id)) {
        selectedIdsRef.current.clear();
        selectedIdsRef.current.add(id);
        syncSelectionVisuals();
      }

      dragAnchorStart = { id, x: node.x(), y: node.y() };
      groupDragStarts.clear();
      for (const selectedId of selectedIdsRef.current) {
        const selectedNode = nodesMap.get(selectedId);
        if (selectedNode) {
          groupDragStarts.set(selectedId, { x: selectedNode.x(), y: selectedNode.y() });
          if (selectedNode.getLayer() !== activeLayer) {
            selectedNode.moveTo(activeLayer);
          }
          selectedNode.visible(true);
        }
      }
      objectLayer.batchDraw();
      activeLayer.batchDraw();
    };

    const handleDragMove = (id, node) => {
      if (!dragAnchorStart || dragAnchorStart.id !== id) return;
      const dx = node.x() - dragAnchorStart.x;
      const dy = node.y() - dragAnchorStart.y;

      for (const [selectedId, startPos] of groupDragStarts.entries()) {
        if (selectedId === id) continue;
        const other = nodesMap.get(selectedId);
        if (other) {
          other.position({ x: startPos.x + dx, y: startPos.y + dy });
        }
      }
    };

    const handleDragEnd = () => {
      if (isReadOnlyRef.current || groupDragStarts.size === 0) {
        dragAnchorStart = null;
        groupDragStarts.clear();
        return;
      }

      const movedIds = [...groupDragStarts.keys()];
      dragAnchorStart = null;
      groupDragStarts.clear();

      for (const movedId of movedIds) {
        const movedNode = nodesMap.get(movedId);
        if (movedNode && movedNode.getLayer() !== objectLayer) {
          movedNode.moveTo(objectLayer);
          if (movedNode.getAttr('objectType') === 'frame') {
            movedNode.moveToBottom();
          }
        }
      }

      ydoc.transact(() => {
        const now = Date.now();
        for (const movedId of movedIds) {
          const movedNode = nodesMap.get(movedId);
          const yObj = yObjects.get(movedId);
          if (!movedNode || !(yObj instanceof Y.Map)) continue;
          const data = movedNode.getAttr('objectData');
          const { x, y } = nodeToTopLeft(movedNode, data);
          yObj.set('x', x);
          yObj.set('y', y);
          yObj.set('updatedAt', now);
        }
      }, LOCAL_ORIGIN);

      activeLayer.batchDraw();
      objectLayer.batchDraw();
    };

    const handleDoubleClick = (data, node) => {
      if (isReadOnlyRef.current) return;
      transformer.nodes([]);
      overlayLayer.batchDraw();

      const scale = stage.scaleX() || 1;
      const pos = node.position();

      if (data.type === 'frame') {
        setEditing({
          id: data.id,
          type: data.type,
          value: data.text,
          left: pos.x * scale + stage.x(),
          top: (pos.y - 30) * scale + stage.y(),
          width: Math.max(160, 220 * scale),
          height: 32,
          fontSize: Math.max(12, (data.fontSize || 14) * scale),
          fill: '#ffffff',
        });
        return;
      }

      setEditing({
        id: data.id,
        type: data.type,
        value: data.text,
        left: pos.x * scale + stage.x(),
        top: pos.y * scale + stage.y(),
        width: Math.max(120, data.width * scale),
        height: Math.max(40, data.height * scale),
        fontSize: Math.max(12, data.fontSize * scale),
        fill: data.type === 'sticky' ? data.fill : '#ffffff',
      });
    };

    // Commit resize transforms in a single local undo step
    transformer.on('transformend', () => {
      if (isReadOnlyRef.current) return;
      const nodes = transformer.nodes();
      if (nodes.length === 0) return;

      ydoc.transact(() => {
        const now = Date.now();
        for (const node of nodes) {
          const data = node.getAttr('objectData');
          const yObj = yObjects.get(data?.id);
          if (!data || !(yObj instanceof Y.Map)) continue;

          const patch = extractTransformPatch(node, data);
          for (const [key, value] of Object.entries(patch)) {
            yObj.set(key, value);
          }
          yObj.set('updatedAt', now);

          const updated = { ...data, ...patch };
          updateKonvaNode(node, updated, isReadOnlyRef.current);
          dataBoxes.set(updated.id, getDataWorldBox(updated));
        }
      }, LOCAL_ORIGIN);

      objectLayer.batchDraw();
      overlayLayer.batchDraw();
      syncCommentedObjectBoxes();
    });

    const renderRemoteSelections = (peers) => {
      remoteSelectionsGroup.destroyChildren();
      for (const peer of peers) {
        for (const id of peer.selectedIds) {
          const box = dataBoxes.get(id);
          if (!box) continue;
          remoteSelectionsGroup.add(
            new Konva.Rect({
              x: box.x - 2,
              y: box.y - 2,
              width: box.width + 4,
              height: box.height + 4,
              stroke: peer.user.color,
              strokeWidth: 2,
              dash: [5, 3],
              cornerRadius: 4,
              listening: false,
              perfectDrawEnabled: false,
              shadowForStrokeEnabled: false,
            })
          );
          remoteSelectionsGroup.add(
            new Konva.Text({
              x: box.x - 2,
              y: box.y - 18,
              text: peer.user.name,
              fontSize: 11,
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontStyle: 'bold',
              fill: peer.user.color,
              listening: false,
              perfectDrawEnabled: false,
              shadowForStrokeEnabled: false,
            })
          );
        }
      }
      overlayLayer.batchDraw();
    };

    const applySingleObject = (id, rawValue, viewRect) => {
      const data = readObjectFromYMap(rawValue);
      if (!data) {
        const existingNode = nodesMap.get(id);
        if (existingNode) {
          existingNode.destroy();
          nodesMap.delete(id);
          dataBoxes.delete(id);
          return selectedIdsRef.current.delete(id);
        }
        return false;
      }

      const box = getDataWorldBox(data);
      dataBoxes.set(id, box);

      const showText = lodTextVisibleRef.current;
      const hiddenByLod = !showText && data.type === 'text' && !data.bgFill;
      const shouldShow =
        selectedIdsRef.current.has(id) || (!hiddenByLod && rectsIntersect(viewRect, box));
      const existingNode = nodesMap.get(id);

      if (existingNode) {
        updateKonvaNode(existingNode, data, isReadOnlyRef.current);
        setNodeTextVisible(existingNode, showText);
        if (existingNode.getLayer() === objectLayer && existingNode.visible() !== shouldShow) {
          existingNode.visible(shouldShow);
        }
      } else {
        const created = createKonvaNode(data, {
          isReadOnly: isReadOnlyRef.current,
          onSelect: handleSelect,
          onDragStart: handleDragStart,
          onDragMove: handleDragMove,
          onDragEnd: handleDragEnd,
          onDoubleClick: handleDoubleClick,
        });
        if (created) {
          setNodeTextVisible(created, showText);
          created.visible(shouldShow);
          nodesMap.set(id, created);
          objectLayer.add(created);
          if (data.type === 'frame') {
            created.moveToBottom();
          }
        }
      }
      return false;
    };

    const finishYjsSync = (selectionChanged) => {
      objectLayer.batchDraw();
      if (selectionChanged || selectedIdsRef.current.size > 0) {
        syncSelectionVisuals();
      }
      if (awarenessRef.current) {
        const peers = getRemotePeers(awarenessRef.current);
        if (peers.some((p) => p.selectedIds.length > 0)) {
          renderRemoteSelections(peers);
        }
      }
      syncCommentedObjectBoxes();
    };

    const syncFromYjs = () => {
      const seen = new Set();
      let selectionChanged = false;
      const viewRect = getViewportWorldRect(stage, CULL_PADDING_PX);

      yObjects.forEach((rawValue, id) => {
        seen.add(id);
        applySingleObject(id, rawValue, viewRect);
      });

      for (const [id, node] of nodesMap.entries()) {
        if (!seen.has(id)) {
          node.destroy();
          nodesMap.delete(id);
          dataBoxes.delete(id);
          if (selectedIdsRef.current.delete(id)) {
            selectionChanged = true;
          }
        }
      }

      finishYjsSync(selectionChanged);
    };

    // O(1) incremental sync: only touch the exact changed object IDs instead of scanning 2,000 items
    const handleYjsDeepEvents = (events) => {
      if (!Array.isArray(events) || events.length === 0) {
        syncFromYjs();
        return;
      }

      const changedIds = new Set();
      for (const event of events) {
        if (event.target === yObjects && event.changes?.keys) {
          for (const key of event.changes.keys.keys()) {
            changedIds.add(key);
          }
        } else if (event.path && event.path.length > 0 && typeof event.path[0] === 'string') {
          changedIds.add(event.path[0]);
        } else {
          syncFromYjs();
          return;
        }
      }

      if (changedIds.size === 0) return;

      const viewRect = getViewportWorldRect(stage, CULL_PADDING_PX);
      let selectionChanged = false;
      for (const id of changedIds) {
        if (applySingleObject(id, yObjects.get(id), viewRect)) {
          selectionChanged = true;
        }
      }
      finishYjsSync(selectionChanged);
    };

    yObjects.observeDeep(handleYjsDeepEvents);

    // Marquee selection box on empty stage in select mode
    let marqueeStart = null;
    let marqueeMoved = false;

    stage.on('click tap', (e) => {
      if (e.target !== stage) return;

      if (toolRef.current === 'comment' && canCommentRef.current && !spacePressedRef.current) {
        const pointer = stage.getRelativePointerPosition();
        if (pointer) {
          setCommentComposer({
            objectId: formatPinObjectId(pointer.x, pointer.y),
            isFreePin: true,
            x: pointer.x,
            y: pointer.y,
          });
        }
        handleToolChange(isReadOnlyRef.current ? 'pan' : 'select', { keepComposer: true });
        return;
      }

      if (isReadOnlyRef.current && !e.evt?.shiftKey) {
        clearSelection();
      }
    });

    stage.on('mousedown touchstart', (e) => {
      if (e.target !== stage) return;
      setEditing(null);

      if (e.evt?.button === 1) {
        stage.draggable(true);
        return;
      }

      if (isReadOnlyRef.current || toolRef.current !== 'select' || spacePressedRef.current) {
        return;
      }

      const pointer = stage.getRelativePointerPosition();
      if (!pointer) return;
      marqueeStart = pointer;
      marqueeMoved = false;
      marqueeRect.setAttrs({ x: pointer.x, y: pointer.y, width: 0, height: 0, visible: true });
      overlayLayer.batchDraw();
    });

    stage.on('mousemove touchmove', () => {
      if (!marqueeStart) return;
      const pointer = stage.getRelativePointerPosition();
      if (!pointer) return;

      const box = normalizeRect(marqueeStart, pointer);
      if (box.width > DRAG_CLICK_THRESHOLD || box.height > DRAG_CLICK_THRESHOLD) {
        marqueeMoved = true;
      }
      marqueeRect.setAttrs(box);
      overlayLayer.batchDraw();
    });

    stage.on('mouseup touchend', (e) => {
      if (e.evt?.button === 1) {
        applyStageMode();
        return;
      }

      if (!marqueeStart) return;

      const pointer = stage.getRelativePointerPosition() || marqueeStart;
      const box = normalizeRect(marqueeStart, pointer);
      marqueeStart = null;
      marqueeRect.visible(false);

      if (marqueeMoved) {
        const shiftKey = Boolean(e.evt?.shiftKey);
        if (!shiftKey) {
          selectedIdsRef.current.clear();
        }
        for (const [id, nodeBox] of dataBoxes.entries()) {
          if (rectsIntersect(box, nodeBox)) {
            selectedIdsRef.current.add(id);
          }
        }
        syncSelectionVisuals();
      } else if (!e.evt?.shiftKey) {
        selectedIdsRef.current.clear();
        syncSelectionVisuals();
      }

      overlayLayer.batchDraw();
    });

    // Wheel zoom centered on pointer position (rAF-throttled culling & React state)
    stage.on('wheel', (e) => {
      e.evt.preventDefault();
      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const oldScale = stage.scaleX() || 1;
      const mousePointTo = {
        x: (pointer.x - stage.x()) / oldScale,
        y: (pointer.y - stage.y()) / oldScale,
      };

      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const nextScale = clampScale(direction > 0 ? oldScale * ZOOM_STEP : oldScale / ZOOM_STEP);

      stage.scale({ x: nextScale, y: nextScale });
      stage.position({
        x: pointer.x - mousePointTo.x * nextScale,
        y: pointer.y - mousePointTo.y * nextScale,
      });
      scheduleViewportSync({ forceDraw: true, updateZoom: true });
    });

    stage.on('dragstart', (e) => {
      if (e.target === stage) {
        stage.container().style.cursor = 'grabbing';
        panBasePosRef.current = { x: stage.x(), y: stage.y() };
        // Disable hit-graph redraws during stage panning for big FPS gains on dense boards
        objectLayer.listening(false);
        overlayLayer.listening(false);
        setEditing(null);
      }
    });

    stage.on('dragmove', (e) => {
      if (e.target === stage) {
        scheduleViewportSync({ skipReact: true });
      }
    });

    stage.on('dragend', (e) => {
      if (e.target === stage) {
        objectLayer.listening(true);
        overlayLayer.listening(true);
        applyStageMode();
        scheduleViewportSync({ forceDraw: true });
      }
    });

    // Resize stage with container
    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      stage.width(rect.width);
      stage.height(rect.height);
      scheduleViewportSync({ forceDraw: true });
    });
    resizeObserver.observe(container);

    // Attach per-board IndexedDB persistence for offline support & instant load.
    const idbProvider = createOfflinePersistence(boardId, ydoc);
    const handleIdbSynced = () => {
      setLocalSynced(true);
      onConnectionChangeRef.current?.({ localSynced: true });
      syncFromYjs();
    };
    idbProvider.on('synced', handleIdbSynced);

    onConnectionChangeRef.current?.({
      status: 'connecting',
      synced: false,
      localSynced: false,
      unsyncedChanges: 0,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    });

    let authRetryCount = 0;
    let disposed = false;

    const provider = new HocuspocusProvider({
      url: WS_URL,
      name: `board:${boardId}`,
      document: ydoc,
      token: async () => {
        const current = getAccessToken();
        if (current) return current;
        const refreshed = await authApi.refresh();
        return refreshed?.accessToken || '';
      },
      onStatus: ({ status }) => {
        onConnectionChangeRef.current?.({ status });
      },
      onUnsyncedChanges: ({ number }) => {
        onConnectionChangeRef.current?.({ unsyncedChanges: number });
      },
      onSynced: ({ state }) => {
        setServerSynced(state);
        onConnectionChangeRef.current?.({ synced: state });
        if (state) {
          authRetryCount = 0;
          setAuthError('');
          syncFromYjs();
        }
      },
      onAuthenticationFailed: async ({ reason }) => {
        setServerSynced(false);
        onConnectionChangeRef.current?.({ synced: false, status: 'disconnected' });

        if (authRetryCount < 1 && !disposed) {
          authRetryCount += 1;
          const refreshed = await authApi.refresh();
          if (refreshed?.accessToken && !disposed) {
            await provider.authenticate();
            return;
          }
        }

        if (!disposed) {
          setAuthError(reason || 'Realtime authentication failed');
        }
      },
    });

    const handleOnline = () => {
      onConnectionChangeRef.current?.({ isOnline: true });
      if (!provider.synced) {
        authRetryCount = 0;
        provider.connect();
      }
    };
    const handleOffline = () => {
      onConnectionChangeRef.current?.({ isOnline: false, synced: false });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Setup Yjs Awareness for live cursors, names, and selected IDs (~15 Hz throttle)
    const awareness = provider.awareness;
    awarenessRef.current = awareness;

    const localUser = currentUserRef.current;
    if (localUser) {
      awareness.setLocalStateField('user', {
        id: localUser.id,
        name: localUser.name,
        avatarUrl: localUser.avatarUrl || null,
        color: cursorColorFor(localUser.id || localUser.name),
      });
    }
    awareness.setLocalStateField('cursor', null);
    awareness.setLocalStateField('selectedIds', [...selectedIdsRef.current]);

    const sendCursorThrottled = createThrottle((cursorPos) => {
      if (awarenessRef.current) {
        awarenessRef.current.setLocalStateField('cursor', cursorPos);
      }
    }, CURSOR_THROTTLE_MS);

    const handleAwarenessChange = () => {
      const peers = getRemotePeers(awareness);
      setRemotePeers(peers);
      renderRemoteSelections(peers);

      const signature = peers
        .map((p) => `${p.clientId}:${p.user.name}:${p.user.color}:${p.user.avatarUrl || ''}`)
        .sort()
        .join('|');
      if (signature !== lastPeersSignatureRef.current) {
        lastPeersSignatureRef.current = signature;
        onPeersChangeRef.current?.(peers);
      }
    };

    awareness.on('change', handleAwarenessChange);
    handleAwarenessChange();

    stage.on('mousemove.presence touchmove.presence', () => {
      const pointer = stage.getRelativePointerPosition();
      if (!pointer) return;
      sendCursorThrottled({ x: Math.round(pointer.x), y: Math.round(pointer.y) });
    });

    const handlePointerLeave = () => {
      sendCursorThrottled.cancel();
      if (awarenessRef.current) {
        awarenessRef.current.setLocalStateField('cursor', null);
      }
    };
    container.addEventListener('mouseleave', handlePointerLeave);

    onActionsReadyRef.current?.({
      applyPlan: (plan) => {
        if (isReadOnlyRef.current || !ydocRef.current || !yObjectsRef.current) return null;
        const meta = applyAiPlanToYDoc(
          ydocRef.current,
          yObjectsRef.current,
          plan,
          currentUserRef.current?.id || null
        );
        // Auto-frame the newly generated AI diagram / summary so it is never stranded offscreen
        if (meta?.createdObjectIds?.length > 0) {
          const createdObjects = meta.createdObjectIds
            .map((id) => yObjectsRef.current.get(id)?.toJSON?.())
            .filter(Boolean);
          const createdBounds = getObjectsBounds(createdObjects, 72);
          if (createdBounds) {
            fitToBounds(createdBounds);
          }
        }
        return meta;
      },
      getViewportCenter: () => {
        if (!stageRef.current) return null;
        return getViewportCenterWorld(stageRef.current);
      },
      insertTemplate: (templateId) => {
        if (isReadOnlyRef.current || !ydocRef.current || !yObjectsRef.current || !stageRef.current) {
          return null;
        }
        const center = getViewportCenterWorld(stageRef.current);
        const result = insertTemplateToYDoc(
          ydocRef.current,
          yObjectsRef.current,
          templateId,
          center,
          currentUserRef.current?.id || null
        );
        if (result.bounds) {
          fitToBounds(result.bounds);
        }
        return result;
      },
      insertStickies: (texts, color = { fill: '#fef08a', stroke: '#eab308' }) => {
        if (isReadOnlyRef.current || !ydocRef.current || !yObjectsRef.current || !stageRef.current) {
          return null;
        }
        const list = (texts || []).map((t) => String(t).trim()).filter(Boolean);
        if (list.length === 0) return null;

        const center = getViewportCenterWorld(stageRef.current);
        const stickyW = 190;
        const stickyH = 150;
        const gap = 20;
        const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(list.length))));
        const rows = Math.ceil(list.length / cols);
        const gridW = cols * stickyW + (cols - 1) * gap;
        const gridH = rows * stickyH + (rows - 1) * gap;
        const startX = Math.round(center.x - gridW / 2);
        const startY = Math.round(center.y - gridH / 2);
        const createdIds = [];
        const now = Date.now();

        ydocRef.current.transact(() => {
          list.forEach((text, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const id = crypto.randomUUID();
            const yObj = new Y.Map();
            yObj.set('id', id);
            yObj.set('type', 'sticky');
            yObj.set('x', startX + col * (stickyW + gap));
            yObj.set('y', startY + row * (stickyH + gap));
            yObj.set('width', stickyW);
            yObj.set('height', stickyH);
            yObj.set('fill', color.fill || '#fef08a');
            yObj.set('stroke', color.stroke || '#eab308');
            yObj.set('text', text);
            yObj.set('fontSize', 15);
            yObj.set('createdBy', currentUserRef.current?.id || null);
            yObj.set('updatedAt', now);
            yObjectsRef.current.set(id, yObj);
            createdIds.push(id);
          });
        }, LOCAL_ORIGIN);

        toolRef.current = 'select';
        setTool('select');
        selectedIdsRef.current.clear();
        for (const id of createdIds) selectedIdsRef.current.add(id);
        applyStageMode();
        syncSelectionVisuals();
        return createdIds;
      },
      exportBoard: async ({ format, scope = 'all', title = 'mirro-board' }) => {
        const objects = [];
        for (const node of nodesMap.values()) {
          const data = node.getAttr('objectData');
          if (data) objects.push(data);
        }

        const options = {
          stage,
          objectLayer,
          activeLayer,
          overlayLayer,
          nodesMap,
          objects,
          scope,
          title,
        };

        if (format === 'svg') {
          exportBoardAsSvg(options);
        } else if (format === 'pdf') {
          await exportBoardAsPdf(options);
        } else {
          exportBoardAsPng(options);
        }
      },
    });

    return () => {
      onActionsReadyRef.current?.(null);
      disposed = true;
      if (viewportRafRef.current !== null) {
        cancelAnimationFrame(viewportRafRef.current);
        viewportRafRef.current = null;
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      idbProvider.off('synced', handleIdbSynced);
      idbProvider.destroy();
      sendCursorThrottled.cancel();
      container.removeEventListener('mouseleave', handlePointerLeave);
      awareness.off('change', handleAwarenessChange);
      awarenessRef.current = null;
      lastPeersSignatureRef.current = '';
      lastCommentBoxesSigRef.current = '';
      onPeersChangeRef.current?.([]);
      resizeObserver.disconnect();
      undoManager.off('stack-item-added', updateUndoState);
      undoManager.off('stack-item-popped', updateUndoState);
      undoManager.off('stack-cleared', updateUndoState);
      undoManager.destroy();
      yObjects.unobserveDeep(handleYjsDeepEvents);
      nodesMap.clear();
      dataBoxes.clear();
      selectedIds.clear();
      provider.destroy();
      ydoc.destroy();
      stage.destroy();
      stageRef.current = null;
      layerRef.current = null;
      activeLayerRef.current = null;
      overlayLayerRef.current = null;
      nodesMapRef.current = null;
      transformerRef.current = null;
      readOnlySelectionGroupRef.current = null;
      ydocRef.current = null;
      yObjectsRef.current = null;
      undoManagerRef.current = null;
    };
  }, [
    applyStageMode,
    boardId,
    clearSelection,
    fitToBounds,
    handleToolChange,
    scheduleViewportSync,
    syncCommentedObjectBoxes,
    syncSelectionVisuals,
  ]);

  // Global keyboard shortcuts (ignored while typing inside inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (isTypingTarget(e.target)) return;

      if (e.code === 'Space' && !spacePressedRef.current) {
        e.preventDefault();
        spacePressedRef.current = true;
        applyStageMode();
        return;
      }

      if (e.key === 'Escape') {
        clearSelection();
        setEditing(null);
        setCommentComposer(null);
        if (toolRef.current === 'comment') {
          handleToolChange(isReadOnlyRef.current ? 'pan' : 'select');
        }
        return;
      }

      if (!e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'c' && canCommentRef.current) {
        handleToolChange('comment');
        return;
      }

      if (isReadOnlyRef.current) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
        return;
      }

      if (!mod && e.key.toLowerCase() === 'v') {
        handleToolChange('select');
      } else if (!mod && e.key.toLowerCase() === 'h') {
        handleToolChange('pan');
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
        applyStageMode();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [applyStageMode, clearSelection, deleteSelected, handleRedo, handleToolChange, handleUndo]);

  function zoomAroundCenter(multiplier) {
    const stage = stageRef.current;
    if (!stage) return;

    if (multiplier === null) {
      stage.scale({ x: 1, y: 1 });
      stage.position({ x: 0, y: 0 });
      scheduleViewportSync({ forceDraw: true, updateZoom: true });
      return;
    }

    const oldScale = stage.scaleX() || 1;
    const nextScale = clampScale(oldScale * multiplier);
    const center = { x: stage.width() / 2, y: stage.height() / 2 };
    const worldCenter = {
      x: (center.x - stage.x()) / oldScale,
      y: (center.y - stage.y()) / oldScale,
    };

    stage.scale({ x: nextScale, y: nextScale });
    stage.position({
      x: center.x - worldCenter.x * nextScale,
      y: center.y - worldCenter.y * nextScale,
    });
    scheduleViewportSync({ forceDraw: true, updateZoom: true });
  }

  function handleAddShape(type) {
    if (isReadOnly || !stageRef.current || !yObjectsRef.current || !ydocRef.current) return;

    const center = getViewportCenterWorld(stageRef.current);
    const jitter = () => Math.round((Math.random() - 0.5) * 40);
    const { id, yObj } = createObjectYMap(type, {
      x: center.x + jitter(),
      y: center.y + jitter(),
      createdBy: currentUserId,
    });

    ydocRef.current.transact(() => {
      yObjectsRef.current.set(id, yObj);
    }, LOCAL_ORIGIN);

    toolRef.current = 'select';
    setTool('select');
    selectedIdsRef.current.clear();
    selectedIdsRef.current.add(id);
    applyStageMode();
    syncSelectionVisuals();
  }

  function commitTextEdit() {
    if (!editing || !yObjectsRef.current || !ydocRef.current) {
      setEditing(null);
      syncSelectionVisuals();
      return;
    }

    const yObj = yObjectsRef.current.get(editing.id);
    if (yObj instanceof Y.Map && !isReadOnly) {
      ydocRef.current.transact(() => {
        yObj.set('text', editing.value);
        yObj.set('updatedAt', Date.now());
      }, LOCAL_ORIGIN);
    }

    setEditing(null);
    syncSelectionVisuals();
  }

  return (
    <div
      className="relative flex-1 overflow-hidden bg-surface-secondary/50"
      style={{
        backgroundImage: 'radial-gradient(circle, rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    >
      {authError && (
        <div className="absolute left-1/2 top-4 z-30 w-full max-w-md -translate-x-1/2 px-4">
          <AlertMessage
            status="danger"
            title="Realtime connection rejected"
            description={authError}
            role="alert"
          />
        </div>
      )}

      <div ref={containerRef} className="h-full w-full" />

      <div
        ref={panOverlayRef}
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <RemoteCursors peers={remotePeers} viewport={viewport} />

        <CommentPinsOverlay
          boardId={boardId}
          canComment={canComment}
          threads={threads}
          objectBoxes={objectBoxes}
          viewport={viewport}
          composer={commentComposer}
          onCloseComposer={() => setCommentComposer(null)}
          onThreadsChanged={onThreadsChanged}
        />
      </div>

      {editing && (
        <textarea
          autoFocus
          value={editing.value}
          onChange={(e) => setEditing((prev) => (prev ? { ...prev, value: e.target.value } : null))}
          onBlur={commitTextEdit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setEditing(null);
              syncSelectionVisuals();
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commitTextEdit();
            }
          }}
          style={{
            position: 'absolute',
            left: `${editing.left}px`,
            top: `${editing.top}px`,
            width: `${editing.width}px`,
            height: `${editing.height}px`,
            fontSize: `${editing.fontSize}px`,
            background: editing.fill,
          }}
          className="z-30 resize-none rounded-lg border border-accent px-2.5 py-1.5 leading-snug text-gray-900 shadow-md outline-none"
        />
      )}

      <BoardToolbar
        tool={tool}
        onToolChange={handleToolChange}
        isReadOnly={isReadOnly}
        canComment={canComment}
        isReady={localSynced || serverSynced}
        selectedCount={selectedCount}
        canUndo={canUndo}
        canRedo={canRedo}
        zoomPercent={zoomPercent}
        onAddShape={handleAddShape}
        onOpenVoice={onOpenVoice}
        onDeleteSelected={deleteSelected}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={() => zoomAroundCenter(ZOOM_STEP)}
        onZoomOut={() => zoomAroundCenter(1 / ZOOM_STEP)}
        onResetView={() => zoomAroundCenter(null)}
      />
    </div>
  );
}
