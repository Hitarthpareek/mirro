const CLUSTER_COLORS = [
  { fill: 'rgba(219, 234, 254, 0.30)', stroke: '#3b82f6' },
  { fill: 'rgba(224, 231, 255, 0.30)', stroke: '#6366f1' },
  { fill: 'rgba(209, 250, 229, 0.30)', stroke: '#10b981' },
  { fill: 'rgba(243, 232, 255, 0.30)', stroke: '#8b5cf6' },
  { fill: 'rgba(254, 243, 199, 0.35)', stroke: '#f59e0b' },
  { fill: 'rgba(224, 242, 254, 0.35)', stroke: '#0ea5e9' },
];

const NODE_KIND_STYLE = {
  start: { type: 'ellipse', fill: '#d1fae5', stroke: '#10b981', textColor: '#064e3b' },
  end: { type: 'ellipse', fill: '#dcfce7', stroke: '#16a34a', textColor: '#14532d' },
  external: { type: 'ellipse', fill: '#cffafe', stroke: '#06b6d4', textColor: '#164e63' },
  user: { type: 'ellipse', fill: '#cffafe', stroke: '#06b6d4', textColor: '#164e63' },
  process: { type: 'rect', fill: '#dbeafe', stroke: '#3b82f6', textColor: '#1e3a8a' },
  step: { type: 'rect', fill: '#dbeafe', stroke: '#3b82f6', textColor: '#1e3a8a' },
  service: { type: 'rect', fill: '#e0e7ff', stroke: '#6366f1', textColor: '#312e81' },
  api: { type: 'rect', fill: '#e0e7ff', stroke: '#6366f1', textColor: '#312e81' },
  decision: { type: 'rect', fill: '#fef3c7', stroke: '#f59e0b', textColor: '#78350f' },
  data: { type: 'rect', fill: '#f3e8ff', stroke: '#8b5cf6', textColor: '#4c1d95' },
  db: { type: 'rect', fill: '#f3e8ff', stroke: '#8b5cf6', textColor: '#4c1d95' },
  error: { type: 'rect', fill: '#ffe4e6', stroke: '#f43f5e', textColor: '#881337' },
  warning: { type: 'rect', fill: '#ffe4e6', stroke: '#f43f5e', textColor: '#881337' },
  note: { type: 'sticky', fill: '#fef9c3', stroke: '#eab308', textColor: '#1f2937' },
};

function computeBoardBounds(objects) {
  if (!objects || objects.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, empty: true };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const x = Number(obj.x) || 0;
    const y = Number(obj.y) || 0;
    const w = Number(obj.w ?? obj.width) || 180;
    const h = Number(obj.h ?? obj.height) || 120;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + Math.max(0, w));
    maxY = Math.max(maxY, y + Math.max(0, h));
  }

  return { minX, minY, maxX, maxY, empty: false };
}

function layoutSummaryFrame(objects, summaryText, anchorCenter) {
  const bounds = computeBoardBounds(objects);
  const frameX = bounds.empty ? (anchorCenter?.x ?? 100) - 210 : bounds.maxX + 80;
  const frameY = bounds.empty ? (anchorCenter?.y ?? 100) - 140 : bounds.minY;
  const lineCount = Math.max(4, Math.ceil(summaryText.length / 46) + summaryText.split('\n').length);
  const height = Math.min(520, Math.max(220, lineCount * 22 + 56));
  const width = 420;

  return {
    ops: [
      {
        op: 'create',
        tempId: 'summary-frame',
        object: {
          type: 'frame',
          x: Math.round(frameX),
          y: Math.round(frameY),
          w: width,
          h: height,
          text: 'AI Summary',
          fill: 'rgba(238, 242, 255, 0.55)',
          stroke: '#6366f1',
          fontSize: 14,
        },
      },
      {
        op: 'create',
        tempId: 'summary-sticky',
        object: {
          type: 'sticky',
          x: Math.round(frameX + 20),
          y: Math.round(frameY + 20),
          w: width - 40,
          h: height - 40,
          text: summaryText,
          fill: '#fef9c3',
          stroke: '#eab308',
          fontSize: 14,
        },
      },
    ],
  };
}

function layoutClusters(clusters, stickyMap, anchorCenter) {
  const ops = [];
  const stickyW = 190;
  const stickyH = 150;
  const gap = 20;
  const pad = 28;
  const colsPerRow = 3;
  const frameGapX = 60;
  const frameGapY = 80;

  let cursorX = anchorCenter ? Math.round(anchorCenter.x - 420) : 80;
  let cursorY = anchorCenter ? Math.round(anchorCenter.y - 240) : 80;
  const startX = cursorX;
  let rowMaxH = 0;

  clusters.forEach((cluster, index) => {
    const validIds = (cluster.stickyIds || []).filter((id) => stickyMap.has(id));
    if (validIds.length === 0) return;

    const gridCols = Math.min(2, validIds.length);
    const gridRows = Math.ceil(validIds.length / gridCols);
    const frameW = pad * 2 + gridCols * stickyW + Math.max(0, gridCols - 1) * gap;
    const frameH = pad * 2 + gridRows * stickyH + Math.max(0, gridRows - 1) * gap;

    if (index > 0 && index % colsPerRow === 0) {
      cursorX = startX;
      cursorY += rowMaxH + frameGapY;
      rowMaxH = 0;
    }

    const palette = CLUSTER_COLORS[index % CLUSTER_COLORS.length];

    ops.push({
      op: 'create',
      tempId: `cluster-frame-${index}`,
      object: {
        type: 'frame',
        x: cursorX,
        y: cursorY,
        w: frameW,
        h: frameH,
        text: String(cluster.title || `Cluster ${index + 1}`).slice(0, 60),
        fill: palette.fill,
        stroke: palette.stroke,
        fontSize: 14,
      },
    });

    validIds.forEach((stickyId, idx) => {
      const col = idx % gridCols;
      const row = Math.floor(idx / gridCols);
      ops.push({
        op: 'update',
        id: stickyId,
        patch: {
          x: cursorX + pad + col * (stickyW + gap),
          y: cursorY + pad + row * (stickyH + gap),
        },
      });
    });

    cursorX += frameW + frameGapX;
    rowMaxH = Math.max(rowMaxH, frameH);
  });

  return { ops };
}

function estimateLabelWidth(text, fontSize = 11) {
  const s = String(text || '').trim();
  return Math.min(180, Math.max(54, Math.ceil(s.length * fontSize * 0.64) + 18));
}

function buildDisplayLabel(node) {
  const title = String(node.label || node.id || '').trim();
  const sub = String(node.subtitle || '').trim();
  return sub ? `${title}\n${sub}` : title;
}

function measureNodeSize(node, style) {
  const title = String(node.label || node.id || '').trim();
  const sub = String(node.subtitle || '').trim();
  const longestLine = Math.max(title.length, sub.length);
  const w = Math.min(248, Math.max(188, Math.round(longestLine * 7.6 + 44)));
  const titleLines = Math.max(1, Math.ceil((title.length * 7.8) / (w - 30)));
  const subLines = sub ? Math.max(1, Math.ceil((sub.length * 6.8) / (w - 30))) : 0;
  const minH = style.type === 'ellipse' ? 78 : 72;
  const h = Math.max(minH, titleLines * 20 + subLines * 17 + (sub ? 30 : 28));
  return { w, h };
}

/**
 * Normalizes Gemini's nodes into strictly ordered, disjoint lanes (columns in LR, rows in TB).
 * Guarantees mathematically that NO two lane frames can ever overlap or swallow each other!
 */
function buildOrderedLanes(flowNodes, rawLanes) {
  const laneMap = new Map();
  const orderedIds = [];

  for (const lane of Array.isArray(rawLanes) ? rawLanes : []) {
    if (!lane || !lane.id || laneMap.has(lane.id)) continue;
    laneMap.set(lane.id, {
      id: String(lane.id),
      title: String(lane.title || lane.id).trim().slice(0, 60),
      nodes: [],
    });
    orderedIds.push(String(lane.id));
  }

  for (const node of flowNodes) {
    const targetLaneId = node.laneId || node.groupId || null;
    if (targetLaneId && laneMap.has(targetLaneId)) {
      laneMap.get(targetLaneId).nodes.push(node);
    } else if (orderedIds.length > 0) {
      // Fallback: place unassigned nodes in the first/matching lane instead of spawning orphans
      const fallbackId = targetLaneId || orderedIds[0];
      if (!laneMap.has(fallbackId)) {
        laneMap.set(fallbackId, {
          id: fallbackId,
          title: String(fallbackId).replace(/[_-]+/g, ' '),
          nodes: [],
        });
        orderedIds.push(fallbackId);
      }
      laneMap.get(fallbackId).nodes.push(node);
    } else {
      if (!laneMap.has('__default__')) {
        laneMap.set('__default__', { id: '__default__', title: '', nodes: [] });
        orderedIds.push('__default__');
      }
      laneMap.get('__default__').nodes.push(node);
    }
  }

  return orderedIds.map((id) => laneMap.get(id)).filter((l) => l.nodes.length > 0);
}

/**
 * Builds clean orthogonal / elbow points in RELATIVE coordinates from (start.x, start.y).
 * - Adjacent lanes: crisp horizontal/vertical elbow (`[0,0, midX,0, midX,dy, dx,dy]`)
 * - Same lane: clean right-side (or bottom-side) vertical/horizontal step
 * - Skip-lane or backward edges: routed cleanly along an outer corridor above or below ALL lanes
 *   so arrows NEVER cut straight through intermediate boxes!
 */
function routeConnector({ start, end, fromSide, toSide, laneDiff, isLR, corridorY, corridorX }) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  // Use outer corridor for skip-lane (|laneDiff| >= 2) or backward edges (laneDiff < 0)
  if (corridorY !== null && isLR) {
    return [
      0, 0,
      0, Math.round(corridorY - start.y),
      Math.round(dx), Math.round(corridorY - start.y),
      Math.round(dx), Math.round(dy),
    ];
  }
  if (corridorX !== null && !isLR) {
    return [
      0, 0,
      Math.round(corridorX - start.x), 0,
      Math.round(corridorX - start.x), Math.round(dy),
      Math.round(dx), Math.round(dy),
    ];
  }

  // Straight line if almost perfectly aligned
  if (Math.abs(dy) <= 3 || Math.abs(dx) <= 3) {
    return [0, 0, Math.round(dx), Math.round(dy)];
  }

  // Clean Z-shaped orthogonal elbow between adjacent lanes
  if (fromSide === 'right' || fromSide === 'left') {
    const midX = Math.round(dx / 2);
    return [0, 0, midX, 0, midX, Math.round(dy), Math.round(dx), Math.round(dy)];
  }

  if (laneDiff === 0 && (toSide === 'top' || toSide === 'bottom')) {
    return [0, 0, Math.round(dx), Math.round(dy)];
  }

  const midY = Math.round(dy / 2);
  return [0, 0, 0, midY, Math.round(dx), midY, Math.round(dx), Math.round(dy)];
}

/**
 * Finds the best visual midpoint along a polyline for placing an edge label pill.
 */
function getPolylineMidpoint(origin, relPoints) {
  let bestSeg = null;
  let bestLen = -1;

  for (let i = 0; i < relPoints.length - 2; i += 2) {
    const x1 = origin.x + relPoints[i];
    const y1 = origin.y + relPoints[i + 1];
    const x2 = origin.x + relPoints[i + 2];
    const y2 = origin.y + relPoints[i + 3];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > bestLen) {
      bestLen = len;
      bestSeg = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
    }
  }

  return bestSeg || { x: origin.x, y: origin.y };
}

/**
 * Executive-grade lane-based architecture & workflow diagram layout.
 * Built natively around Mirro's exact primitives:
 * - Each lane = 1 uniform, non-overlapping dashed `frame`
 * - Each node = 1 fused `rect` or `ellipse` with centered `text` (moves as ONE unit!)
 * - Each edge = 1 routed orthogonal `connector` arrow (corridor routing for skip/back edges)
 * - Notes = tidy row of yellow `sticky` cards underneath the diagram
 */
function layoutDiagram(nodes, edges, existingObjects, anchorCenter, options = {}) {
  const { title = '', direction = 'LR', lanes: rawLanes = [], groups = [], notes: extraNotes = [] } = options;
  const isLR = direction !== 'TB';

  const noteNodes = [
    ...nodes.filter((n) => n.kind === 'note'),
    ...(Array.isArray(extraNotes)
      ? extraNotes.filter((t) => typeof t === 'string' && t.trim()).map((text, i) => ({
          id: `extra-note-${i}`,
          label: text.trim(),
          kind: 'note',
        }))
      : []),
  ];
  const flowNodes = nodes.filter((n) => n.kind !== 'note');
  const primaryNodes = flowNodes.length > 0 ? flowNodes : nodes;

  const lanesSource = Array.isArray(rawLanes) && rawLanes.length > 0 ? rawLanes : groups;
  const lanes = buildOrderedLanes(primaryNodes, lanesSource);

  const nodeSizeMap = new Map();
  const nodeStyleMap = new Map();
  const nodeLaneIndex = new Map();

  lanes.forEach((lane, laneIdx) => {
    for (const n of lane.nodes) {
      const style = NODE_KIND_STYLE[n.kind] || NODE_KIND_STYLE.process;
      nodeStyleMap.set(n.id, style);
      nodeSizeMap.set(n.id, measureNodeSize(n, style));
      nodeLaneIndex.set(n.id, laneIdx);
    }
  });

  const framePadX = 32;
  const framePadY = 34;
  const nodeGap = isLR ? 44 : 42;
  const laneGap = isLR ? 128 : 96;

  // Compute uniform node width per column (in LR) or uniform height per row (in TB)
  const laneSpecs = lanes.map((lane) => {
    const sizes = lane.nodes.map((n) => nodeSizeMap.get(n.id));
    const uniformNodeW = Math.max(...sizes.map((s) => s.w), 192);
    const uniformNodeH = Math.max(...sizes.map((s) => s.h), 74);

    if (isLR) {
      const contentH =
        sizes.reduce((sum, s) => sum + s.h, 0) + Math.max(0, sizes.length - 1) * nodeGap;
      return {
        lane,
        nodeW: uniformNodeW,
        frameW: uniformNodeW + framePadX * 2,
        contentH,
        frameH: contentH + framePadY * 2,
      };
    }

    const contentW =
      sizes.reduce((sum, s) => sum + s.w, 0) + Math.max(0, sizes.length - 1) * nodeGap;
    return {
      lane,
      nodeH: uniformNodeH,
      frameH: uniformNodeH + framePadY * 2,
      contentW,
      frameW: contentW + framePadX * 2,
    };
  });

  // Uniform outer frame height (LR) or width (TB) across all lanes for razor-sharp symmetry
  const unifiedCrossSize = isLR
    ? Math.max(...laneSpecs.map((ls) => ls.frameH), 160)
    : Math.max(...laneSpecs.map((ls) => ls.frameW), 280);

  const totalMainSize = isLR
    ? laneSpecs.reduce((s, ls) => s + ls.frameW, 0) + Math.max(0, laneSpecs.length - 1) * laneGap
    : laneSpecs.reduce((s, ls) => s + ls.frameH, 0) + Math.max(0, laneSpecs.length - 1) * laneGap;

  const diagramW = isLR ? totalMainSize : unifiedCrossSize;
  const diagramH = isLR ? unifiedCrossSize : totalMainSize;

  const bounds = computeBoardBounds(existingObjects);
  const originX = bounds.empty
    ? Math.round((anchorCenter?.x ?? 0) - diagramW / 2)
    : Math.round(bounds.maxX + 140);
  const originY = bounds.empty
    ? Math.round((anchorCenter?.y ?? 0) - diagramH / 2)
    : Math.round(bounds.minY);

  const positions = new Map();
  const ops = [];
  const frameRects = [];
  let cursorMain = 0;

  // 1. Uniform, strictly non-overlapping Lane Frames + centered nodes
  laneSpecs.forEach((spec, idx) => {
    const showFrame = spec.lane.id !== '__default__' && Boolean(spec.lane.title);
    const frameX = originX + (isLR ? cursorMain : 0);
    const frameY = originY + (isLR ? 0 : cursorMain);
    const frameW = isLR ? spec.frameW : unifiedCrossSize;
    const frameH = isLR ? unifiedCrossSize : spec.frameH;

    if (showFrame) {
      const palette = CLUSTER_COLORS[idx % CLUSTER_COLORS.length];
      frameRects.push({ x: frameX, y: frameY, w: frameW, h: frameH });
      ops.push({
        op: 'create',
        tempId: `lane-${spec.lane.id}`,
        object: {
          type: 'frame',
          x: Math.round(frameX),
          y: Math.round(frameY),
          w: Math.round(frameW),
          h: Math.round(frameH),
          text: spec.lane.title,
          fill: palette.fill,
          stroke: palette.stroke,
          fontSize: 13,
        },
      });
    }

    if (isLR) {
      let nodeY = frameY + Math.round((frameH - spec.contentH) / 2);
      for (const n of spec.lane.nodes) {
        const s = nodeSizeMap.get(n.id);
        const w = spec.nodeW;
        const h = s.h;
        const x = frameX + framePadX;
        positions.set(n.id, {
          x: Math.round(x),
          y: Math.round(nodeY),
          w: Math.round(w),
          h: Math.round(h),
          node: n,
          style: nodeStyleMap.get(n.id),
          laneIdx: idx,
        });
        nodeY += h + nodeGap;
      }
      cursorMain += frameW + laneGap;
    } else {
      let nodeX = frameX + Math.round((frameW - spec.contentW) / 2);
      for (const n of spec.lane.nodes) {
        const s = nodeSizeMap.get(n.id);
        const w = s.w;
        const h = spec.nodeH;
        const y = frameY + framePadY;
        positions.set(n.id, {
          x: Math.round(nodeX),
          y: Math.round(y),
          w: Math.round(w),
          h: Math.round(h),
          node: n,
          style: nodeStyleMap.get(n.id),
          laneIdx: idx,
        });
        nodeX += w + nodeGap;
      }
      cursorMain += frameH + laneGap;
    }
  });

  // 2. Title aligned cleanly above all frame labels
  const contentMinX = originX;
  const contentMaxX = originX + diagramW;
  const contentMinY = frameRects.length > 0 ? originY - 26 : originY;
  const contentMaxY = originY + diagramH;

  if (title && primaryNodes.length > 0) {
    ops.push({
      op: 'create',
      tempId: 'diagram-title',
      object: {
        type: 'text',
        x: Math.round(contentMinX),
        y: Math.round(contentMinY - 54),
        w: Math.max(460, Math.round(contentMaxX - contentMinX)),
        h: 36,
        text: String(title).slice(0, 90),
        fill: '#0f172a',
        fontSize: 24,
        fontStyle: 'bold',
      },
    });
  }

  // 3. Fused Shape + Label objects (1 draggable Konva node per diagram box!)
  for (const [id, pos] of positions.entries()) {
    const { x, y, w, h, node, style } = pos;
    ops.push({
      op: 'create',
      tempId: `node-${id}`,
      object: {
        type: style.type,
        x,
        y,
        w,
        h,
        fill: style.fill,
        stroke: style.stroke,
        text: buildDisplayLabel(node).slice(0, 120),
        textColor: style.textColor,
        fontSize: 13,
        fontStyle:
          node.kind === 'start' || node.kind === 'end' || node.kind === 'decision'
            ? 'bold'
            : 'normal',
        align: 'center',
        verticalAlign: 'middle',
      },
    });
  }

  // 4. Smart orthogonal connectors + outer corridor routing for skip-lane & back-edges
  const validEdges = (Array.isArray(edges) ? edges : []).filter(
    (e) => e && positions.has(e.from) && positions.has(e.to) && e.from !== e.to
  );

  // Track corridor tracks above/below (LR) or right/left (TB) so multiple long/back edges never overlap
  let topCorridorTrack = 0;
  let bottomCorridorTrack = 0;
  let rightCorridorTrack = 0;
  let leftCorridorTrack = 0;

  // Group adjacent edges per (nodeId, side) to distribute ports cleanly
  const edgeRecords = validEdges.map((edge, idx) => {
    const from = positions.get(edge.from);
    const to = positions.get(edge.to);
    const laneDiff = to.laneIdx - from.laneIdx;

    let fromSide;
    let toSide;
    let corridorY = null;
    let corridorX = null;

    if (isLR) {
      if (laneDiff === 1) {
        fromSide = 'right';
        toSide = 'left';
      } else if (laneDiff === 0) {
        if (to.y >= from.y) {
          fromSide = 'bottom';
          toSide = 'top';
        } else {
          fromSide = 'top';
          toSide = 'bottom';
        }
      } else if (laneDiff < 0) {
        // Back-edge: clean bottom corridor underneath all lane frames
        fromSide = 'bottom';
        toSide = 'bottom';
        corridorY = contentMaxY + 36 + bottomCorridorTrack * 30;
        bottomCorridorTrack += 1;
      } else {
        // Skip-lane forward edge (laneDiff >= 2): clean top corridor above frame labels
        fromSide = 'top';
        toSide = 'top';
        corridorY = contentMinY - 22 - topCorridorTrack * 28;
        topCorridorTrack += 1;
      }
    } else {
      if (laneDiff === 1) {
        fromSide = 'bottom';
        toSide = 'top';
      } else if (laneDiff === 0) {
        if (to.x >= from.x) {
          fromSide = 'right';
          toSide = 'left';
        } else {
          fromSide = 'left';
          toSide = 'right';
        }
      } else if (laneDiff < 0) {
        // Back-edge: left corridor
        fromSide = 'left';
        toSide = 'left';
        corridorX = contentMinX - 38 - leftCorridorTrack * 30;
        leftCorridorTrack += 1;
      } else {
        // Skip-lane: right corridor
        fromSide = 'right';
        toSide = 'right';
        corridorX = contentMaxX + 38 + rightCorridorTrack * 30;
        rightCorridorTrack += 1;
      }
    }

    return { edge, idx, from, to, laneDiff, fromSide, toSide, corridorY, corridorX };
  });

  // Distribute ports evenly along any side carrying multiple connectors
  const buckets = new Map();
  const pushPort = (nodeId, side, rec, isStart) => {
    const key = `${nodeId}:${side}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ rec, isStart, other: isStart ? rec.to : rec.from });
  };

  for (const rec of edgeRecords) {
    pushPort(rec.edge.from, rec.fromSide, rec, true);
    pushPort(rec.edge.to, rec.toSide, rec, false);
  }

  for (const [key, list] of buckets.entries()) {
    const side = key.split(':')[1];
    const verticalEdge = side === 'left' || side === 'right';
    list.sort((a, b) => {
      const ca = verticalEdge ? a.other.y + a.other.h / 2 : a.other.x + a.other.w / 2;
      const cb = verticalEdge ? b.other.y + b.other.h / 2 : b.other.x + b.other.w / 2;
      return ca !== cb ? ca - cb : (a.isStart ? -1 : 1);
    });
    const n = list.length;
    list.forEach((entry, i) => {
      const t = n === 1 ? 0.5 : 0.25 + (0.5 * i) / (n - 1);
      if (entry.isStart) entry.rec.startT = t;
      else entry.rec.endT = t;
    });
  }

  const pointOn = (pos, side, t = 0.5) => {
    const isEllipse = pos.style?.type === 'ellipse';
    if (isEllipse) {
      const cx = pos.x + pos.w / 2;
      const cy = pos.y + pos.h / 2;
      const rx = pos.w / 2;
      const ry = pos.h / 2;
      const n = Math.max(-0.9, Math.min(0.9, 2 * t - 1));
      const root = Math.sqrt(Math.max(0, 1 - n * n));
      if (side === 'right') return { x: cx + rx * root, y: cy + ry * n };
      if (side === 'left') return { x: cx - rx * root, y: cy + ry * n };
      if (side === 'bottom') return { x: cx + rx * n, y: cy + ry * root };
      return { x: cx + rx * n, y: cy - ry * root };
    }
    if (side === 'right') return { x: pos.x + pos.w, y: pos.y + pos.h * t };
    if (side === 'left') return { x: pos.x, y: pos.y + pos.h * t };
    if (side === 'bottom') return { x: pos.x + pos.w * t, y: pos.y + pos.h };
    return { x: pos.x + pos.w * t, y: pos.y };
  };

  // Shift diagram title up slightly if top corridor arrows run above frames
  if (topCorridorTrack > 0) {
    const titleOp = ops.find((o) => o.tempId === 'diagram-title');
    if (titleOp) {
      titleOp.object.y = Math.round(contentMinY - 22 - topCorridorTrack * 28 - 44);
    }
  }

  for (const rec of edgeRecords) {
    const start = pointOn(rec.from, rec.fromSide, rec.startT ?? 0.5);
    const end = pointOn(rec.to, rec.toSide, rec.endT ?? 0.5);
    const relPoints = routeConnector({
      start,
      end,
      fromSide: rec.fromSide,
      toSide: rec.toSide,
      laneDiff: rec.laneDiff,
      isLR,
      corridorY: rec.corridorY,
      corridorX: rec.corridorX,
    });

    const labelText = rec.edge.label ? String(rec.edge.label).trim().slice(0, 28) : '';

    ops.push({
      op: 'create',
      tempId: `edge-${rec.idx}`,
      object: {
        type: 'connector',
        x: Math.round(start.x),
        y: Math.round(start.y),
        w: Math.round(end.x - start.x),
        h: Math.round(end.y - start.y),
        points: relPoints,
        stroke: rec.laneDiff < 0 ? '#64748b' : '#475569',
        text: '',
      },
    });

    if (labelText) {
      const mid = getPolylineMidpoint(start, relPoints);
      const labelW = estimateLabelWidth(labelText, 11);
      const labelH = 20;
      ops.push({
        op: 'create',
        tempId: `edge-label-${rec.idx}`,
        object: {
          type: 'text',
          x: Math.round(mid.x - labelW / 2),
          y: Math.round(mid.y - labelH / 2),
          w: labelW,
          h: labelH,
          text: labelText,
          fill: '#334155',
          bgFill: '#ffffff',
          stroke: '#cbd5e1',
          fontSize: 11,
          fontStyle: 'bold',
          align: 'center',
          verticalAlign: 'middle',
        },
      });
    }
  }

  // 5. Key callout stickies aligned neatly below any bottom corridors
  if (noteNodes.length > 0 && positions.size > 0) {
    let noteX = Math.round(contentMinX);
    const noteY = Math.round(
      contentMaxY + 46 + bottomCorridorTrack * 30
    );

    noteNodes.forEach((n, idx) => {
      const style = NODE_KIND_STYLE.note;
      const size = { w: 230, h: 108 };
      ops.push({
        op: 'create',
        tempId: `diagram-note-${idx}`,
        object: {
          type: 'sticky',
          x: Math.round(noteX),
          y: noteY,
          w: size.w,
          h: size.h,
          text: String(n.label || '').slice(0, 220),
          fill: style.fill,
          stroke: style.stroke,
          fontSize: 13,
        },
      });
      noteX += size.w + 24;
    });
  }

  return { ops };
}

module.exports = {
  NODE_KIND_STYLE,
  computeBoardBounds,
  layoutSummaryFrame,
  layoutClusters,
  layoutDiagram,
};
