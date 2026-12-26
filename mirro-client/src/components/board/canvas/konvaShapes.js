import Konva from 'konva';
import { MIN_BOX_SIZE, MIN_FONT_SIZE, MIN_TEXT_WIDTH } from './constants';

const PERF_PROPS = {
  perfectDrawEnabled: false,
  shadowForStrokeEnabled: false,
};

function isGroupNode(node) {
  return node instanceof Konva.Group;
}

export function nodeToTopLeft(node, data) {
  if (data.type === 'ellipse' && !isGroupNode(node)) {
    return {
      x: Math.round(node.x() - data.width / 2),
      y: Math.round(node.y() - data.height / 2),
    };
  }
  return {
    x: Math.round(node.x()),
    y: Math.round(node.y()),
  };
}

export function createKonvaNode(
  data,
  { isReadOnly, onSelect, onDragStart, onDragMove, onDragEnd, onDoubleClick }
) {
  let node;

  if (data.type === 'sticky') {
    const group = new Konva.Group({
      id: data.id,
      x: data.x,
      y: data.y,
      draggable: !isReadOnly,
    });

    // Flat offset shadow instead of Canvas2D shadowBlur for smooth 60 FPS with 2,000+ stickies
    group.add(
      new Konva.Rect({
        name: 'sticky-shadow',
        x: 3,
        y: 4,
        width: data.width,
        height: data.height,
        fill: 'rgba(15, 23, 42, 0.08)',
        cornerRadius: 10,
        listening: false,
        ...PERF_PROPS,
      })
    );

    group.add(
      new Konva.Rect({
        name: 'sticky-bg',
        width: data.width,
        height: data.height,
        fill: data.fill,
        stroke: data.stroke,
        strokeWidth: 1.5,
        cornerRadius: 10,
        ...PERF_PROPS,
      })
    );

    group.add(
      new Konva.Text({
        name: 'sticky-text',
        x: 14,
        y: 14,
        width: Math.max(40, data.width - 28),
        height: Math.max(40, data.height - 28),
        text: data.text,
        fontSize: data.fontSize,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fill: '#1f2937',
        lineHeight: 1.35,
        wrap: 'word',
        listening: false,
        ...PERF_PROPS,
      })
    );

    node = group;
  } else if (data.type === 'rect') {
    if (data.text) {
      const group = new Konva.Group({
        id: data.id,
        x: data.x,
        y: data.y,
        draggable: !isReadOnly,
      });

      group.add(
        new Konva.Rect({
          name: 'shape-bg',
          width: data.width,
          height: data.height,
          fill: data.fill,
          stroke: data.stroke,
          strokeWidth: 2,
          cornerRadius: 10,
          ...PERF_PROPS,
        })
      );

      group.add(
        new Konva.Text({
          name: 'shape-text',
          x: 12,
          y: 8,
          width: Math.max(40, data.width - 24),
          height: Math.max(24, data.height - 16),
          text: data.text,
          fontSize: data.fontSize || 13,
          fontStyle: data.fontStyle || 'normal',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fill: data.textColor || '#1e293b',
          align: data.align || 'center',
          verticalAlign: data.verticalAlign || 'middle',
          lineHeight: 1.35,
          wrap: 'word',
          listening: false,
          ...PERF_PROPS,
        })
      );

      node = group;
    } else {
      node = new Konva.Rect({
        id: data.id,
        x: data.x,
        y: data.y,
        width: data.width,
        height: data.height,
        fill: data.fill,
        stroke: data.stroke,
        strokeWidth: 2,
        cornerRadius: 8,
        draggable: !isReadOnly,
        ...PERF_PROPS,
      });
    }
  } else if (data.type === 'ellipse') {
    if (data.text) {
      const group = new Konva.Group({
        id: data.id,
        x: data.x,
        y: data.y,
        draggable: !isReadOnly,
      });

      group.add(
        new Konva.Ellipse({
          name: 'shape-bg',
          x: data.width / 2,
          y: data.height / 2,
          radiusX: data.width / 2,
          radiusY: data.height / 2,
          fill: data.fill,
          stroke: data.stroke,
          strokeWidth: 2,
          ...PERF_PROPS,
        })
      );

      group.add(
        new Konva.Text({
          name: 'shape-text',
          x: 18,
          y: 10,
          width: Math.max(40, data.width - 36),
          height: Math.max(24, data.height - 20),
          text: data.text,
          fontSize: data.fontSize || 13,
          fontStyle: data.fontStyle || 'bold',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fill: data.textColor || '#0f172a',
          align: data.align || 'center',
          verticalAlign: data.verticalAlign || 'middle',
          lineHeight: 1.3,
          wrap: 'word',
          listening: false,
          ...PERF_PROPS,
        })
      );

      node = group;
    } else {
      node = new Konva.Ellipse({
        id: data.id,
        x: data.x + data.width / 2,
        y: data.y + data.height / 2,
        radiusX: data.width / 2,
        radiusY: data.height / 2,
        fill: data.fill,
        stroke: data.stroke,
        strokeWidth: 2,
        draggable: !isReadOnly,
        ...PERF_PROPS,
      });
    }
  } else if (data.type === 'text') {
    if (data.bgFill) {
      const group = new Konva.Group({
        id: data.id,
        x: data.x,
        y: data.y,
        draggable: !isReadOnly,
      });

      group.add(
        new Konva.Rect({
          name: 'text-bg',
          width: data.width,
          height: data.height || 20,
          fill: data.bgFill,
          stroke: data.stroke || '#cbd5e1',
          strokeWidth: 1,
          cornerRadius: 6,
          ...PERF_PROPS,
        })
      );

      group.add(
        new Konva.Text({
          name: 'text-label',
          x: 4,
          y: 0,
          width: Math.max(20, data.width - 8),
          height: data.height || 20,
          text: data.text,
          fontSize: data.fontSize,
          fontStyle: data.fontStyle || 'normal',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fill: data.fill,
          align: data.align || 'center',
          verticalAlign: data.verticalAlign || 'middle',
          lineHeight: 1.2,
          listening: false,
          ...PERF_PROPS,
        })
      );

      node = group;
    } else {
      node = new Konva.Text({
        id: data.id,
        x: data.x,
        y: data.y,
        width: data.width,
        height: data.verticalAlign === 'middle' ? data.height : undefined,
        text: data.text,
        fontSize: data.fontSize,
        fontStyle: data.fontStyle || 'normal',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fill: data.fill,
        align: data.align || 'left',
        verticalAlign: data.verticalAlign || 'top',
        lineHeight: 1.3,
        wrap: 'word',
        draggable: !isReadOnly,
        ...PERF_PROPS,
      });
    }
  } else if (data.type === 'connector') {
    const pts =
      Array.isArray(data.points) && data.points.length >= 4
        ? data.points
        : [0, 0, data.width, data.height];

    node = new Konva.Arrow({
      id: data.id,
      x: data.x,
      y: data.y,
      points: pts,
      stroke: data.stroke || '#374151',
      fill: data.stroke || '#374151',
      strokeWidth: 2,
      hitStrokeWidth: 14,
      lineJoin: 'round',
      lineCap: 'round',
      pointerLength: 9,
      pointerWidth: 8,
      draggable: !isReadOnly,
      ...PERF_PROPS,
    });
  } else if (data.type === 'frame') {
    const group = new Konva.Group({
      id: data.id,
      x: data.x,
      y: data.y,
      draggable: !isReadOnly,
    });

    group.add(
      new Konva.Rect({
        name: 'frame-bg',
        width: data.width,
        height: data.height,
        fill: data.fill || 'rgba(241, 245, 249, 0.45)',
        stroke: data.stroke || '#94a3b8',
        strokeWidth: 1.5,
        dash: [6, 4],
        cornerRadius: 12,
        ...PERF_PROPS,
      })
    );

    group.add(
      new Konva.Text({
        name: 'frame-label',
        x: 12,
        y: -22,
        text: data.text || 'Frame',
        fontSize: data.fontSize || 13,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontStyle: 'bold',
        fill: '#334155',
        ...PERF_PROPS,
      })
    );

    node = group;
  } else {
    return null;
  }

  node.setAttr('objectType', data.type);
  node.setAttr('objectData', data);

  node.on('mousedown touchstart', (e) => {
    if (e.evt?.button !== undefined && e.evt.button !== 0) return;
    onSelect?.(data.id, { shiftKey: Boolean(e.evt?.shiftKey), fromPointerDown: true });
  });

  node.on('dragstart', () => {
    onDragStart?.(data.id, node);
  });

  node.on('dragmove', () => {
    onDragMove?.(data.id, node);
  });

  node.on('dragend', () => {
    onDragEnd?.(data.id, node);
  });

  if (
    data.type === 'sticky' ||
    data.type === 'text' ||
    data.type === 'frame' ||
    ((data.type === 'rect' || data.type === 'ellipse') && data.text)
  ) {
    node.on('dblclick dbltap', () => {
      if (isReadOnly) return;
      onDoubleClick?.(node.getAttr('objectData') || data, node);
    });
  }

  return node;
}

export function updateKonvaNode(node, data, isReadOnly) {
  node.setAttr('objectData', data);
  node.draggable(!isReadOnly);

  if (node.isDragging()) return;

  if (data.type === 'sticky') {
    node.position({ x: data.x, y: data.y });
    const shadow = node.findOne('.sticky-shadow');
    const bg = node.findOne('.sticky-bg');
    const txt = node.findOne('.sticky-text');
    if (shadow) shadow.setAttrs({ width: data.width, height: data.height });
    if (bg) {
      bg.setAttrs({
        width: data.width,
        height: data.height,
        fill: data.fill,
        stroke: data.stroke,
      });
    }
    if (txt) {
      const nextW = Math.max(40, data.width - 28);
      const nextH = Math.max(40, data.height - 28);
      if (
        txt.text() !== data.text ||
        txt.width() !== nextW ||
        txt.height() !== nextH ||
        txt.fontSize() !== data.fontSize
      ) {
        txt.setAttrs({ width: nextW, height: nextH, text: data.text, fontSize: data.fontSize });
      }
    }
  } else if (data.type === 'rect') {
    if (isGroupNode(node)) {
      node.position({ x: data.x, y: data.y });
      const bg = node.findOne('.shape-bg');
      const txt = node.findOne('.shape-text');
      if (bg) {
        bg.setAttrs({
          width: data.width,
          height: data.height,
          fill: data.fill,
          stroke: data.stroke,
        });
      }
      if (txt) {
        const nextW = Math.max(40, data.width - 24);
        const nextH = Math.max(24, data.height - 16);
        const nextSize = data.fontSize || 13;
        const nextFill = data.textColor || '#1e293b';
        if (
          txt.text() !== data.text ||
          txt.width() !== nextW ||
          txt.height() !== nextH ||
          txt.fontSize() !== nextSize ||
          txt.fill() !== nextFill
        ) {
          txt.setAttrs({ width: nextW, height: nextH, text: data.text, fontSize: nextSize, fill: nextFill });
        }
      }
    } else {
      node.setAttrs({
        x: data.x,
        y: data.y,
        width: data.width,
        height: data.height,
        fill: data.fill,
        stroke: data.stroke,
      });
    }
  } else if (data.type === 'ellipse') {
    if (isGroupNode(node)) {
      node.position({ x: data.x, y: data.y });
      const bg = node.findOne('.shape-bg');
      const txt = node.findOne('.shape-text');
      if (bg) {
        bg.setAttrs({
          x: data.width / 2,
          y: data.height / 2,
          radiusX: data.width / 2,
          radiusY: data.height / 2,
          fill: data.fill,
          stroke: data.stroke,
        });
      }
      if (txt) {
        txt.setAttrs({
          width: Math.max(40, data.width - 36),
          height: Math.max(24, data.height - 20),
          text: data.text,
          fontSize: data.fontSize || 13,
          fill: data.textColor || '#0f172a',
        });
      }
    } else {
      node.setAttrs({
        x: data.x + data.width / 2,
        y: data.y + data.height / 2,
        radiusX: data.width / 2,
        radiusY: data.height / 2,
        fill: data.fill,
        stroke: data.stroke,
      });
    }
  } else if (data.type === 'text') {
    if (isGroupNode(node)) {
      node.position({ x: data.x, y: data.y });
      const bg = node.findOne('.text-bg');
      const txt = node.findOne('.text-label');
      if (bg) {
        bg.setAttrs({
          width: data.width,
          height: data.height || 20,
          fill: data.bgFill,
          stroke: data.stroke || '#cbd5e1',
        });
      }
      if (txt) {
        txt.setAttrs({
          width: Math.max(20, data.width - 8),
          height: data.height || 20,
          text: data.text,
          fontSize: data.fontSize,
          fill: data.fill,
        });
      }
    } else {
      node.setAttrs({
        x: data.x,
        y: data.y,
        width: data.width,
        height: data.verticalAlign === 'middle' ? data.height : undefined,
        text: data.text,
        fontSize: data.fontSize,
        fontStyle: data.fontStyle || 'normal',
        align: data.align || 'left',
        verticalAlign: data.verticalAlign || 'top',
        fill: data.fill,
      });
    }
  } else if (data.type === 'connector') {
    const pts =
      Array.isArray(data.points) && data.points.length >= 4
        ? data.points
        : [0, 0, data.width, data.height];
    node.setAttrs({
      x: data.x,
      y: data.y,
      points: pts,
      stroke: data.stroke || '#374151',
      fill: data.stroke || '#374151',
    });
  } else if (data.type === 'frame') {
    node.position({ x: data.x, y: data.y });
    const bg = node.findOne('.frame-bg');
    const label = node.findOne('.frame-label');
    if (bg) {
      bg.setAttrs({
        width: data.width,
        height: data.height,
        fill: data.fill || 'rgba(241, 245, 249, 0.45)',
        stroke: data.stroke || '#94a3b8',
      });
    }
    if (label) {
      label.setAttrs({
        text: data.text || 'Frame',
        fontSize: data.fontSize || 13,
      });
    }
  }
}

/**
 * Bakes Konva Transformer scaleX/scaleY back into explicit geometry fields
 * and resets node scale to (1, 1) so Yjs & REST stay axis-aligned.
 */
export function extractTransformPatch(node, data) {
  const sx = node.scaleX();
  const sy = node.scaleY();
  node.scaleX(1);
  node.scaleY(1);

  if (data.type === 'connector') {
    const patch = {
      x: Math.round(node.x()),
      y: Math.round(node.y()),
      width: Math.round(data.width * sx),
      height: Math.round(data.height * sy),
    };
    if (Array.isArray(data.points) && data.points.length >= 4) {
      patch.points = data.points.map((v, idx) => Math.round(v * (idx % 2 === 0 ? sx : sy)));
    }
    return patch;
  }

  if (data.type === 'text') {
    const width = Math.max(MIN_TEXT_WIDTH, Math.round(data.width * sx));
    const fontSize = Math.max(MIN_FONT_SIZE, Math.round(data.fontSize * Math.max(0.5, sy)));
    return {
      x: Math.round(node.x()),
      y: Math.round(node.y()),
      width,
      fontSize,
    };
  }

  const width = Math.max(MIN_BOX_SIZE, Math.round(data.width * Math.abs(sx)));
  const height = Math.max(MIN_BOX_SIZE, Math.round(data.height * Math.abs(sy)));

  if (data.type === 'ellipse' && !isGroupNode(node)) {
    return {
      x: Math.round(node.x() - width / 2),
      y: Math.round(node.y() - height / 2),
      width,
      height,
    };
  }

  return {
    x: Math.round(node.x()),
    y: Math.round(node.y()),
    width,
    height,
  };
}

/**
 * Toggles inner text visibility on a single Konva node for zoomed-out LOD rendering.
 */
export function setNodeTextVisible(node, showText) {
  const type = node.getAttr('objectType');
  if (type === 'sticky') {
    const txt = node.findOne('.sticky-text');
    if (txt && txt.visible() !== showText) txt.visible(showText);
  } else if (type === 'rect' || type === 'ellipse') {
    if (isGroupNode(node)) {
      const txt = node.findOne('.shape-text');
      if (txt && txt.visible() !== showText) txt.visible(showText);
    }
  } else if (type === 'text') {
    if (isGroupNode(node)) {
      const txt = node.findOne('.text-label');
      if (txt && txt.visible() !== showText) txt.visible(showText);
    } else if (node.visible() !== showText) {
      node.visible(showText);
    }
  } else if (type === 'frame') {
    const label = node.findOne('.frame-label');
    if (label && label.visible() !== showText) label.visible(showText);
  }
}

/**
 * Bulk LOD pass invoked only when crossing the zoom threshold.
 */
export function applyLodVisibility(nodesMap, showText) {
  for (const node of nodesMap.values()) {
    setNodeTextVisible(node, showText);
  }
}

/**
 * Keeps all frames rendered behind other canvas objects.
 */
export function syncZOrder(nodesMap) {
  for (const node of nodesMap.values()) {
    if (node.getAttr('objectType') === 'frame') {
      node.moveToBottom();
    }
  }
}
