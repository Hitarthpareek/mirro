import Konva from 'konva';
import { getObjectsBounds, getViewportWorldRect } from './geometry.js';
import { applyLodVisibility } from './konvaShapes.js';

const FONT_FAMILY = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MAX_CANVAS_SIDE = 6400;
const MAX_CANVAS_AREA = 24_000_000;

function sanitizeFileName(title) {
  const cleaned = String(title || 'mirro-board')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'mirro-board';
}

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text, maxWidth, fontSize) {
  const raw = String(text ?? '');
  if (!raw) return [];
  // Approximate average glyph width for sans-serif fonts
  const maxChars = Math.max(4, Math.floor(maxWidth / (fontSize * 0.56)));
  const lines = [];

  for (const paragraph of raw.split('\n')) {
    if (!paragraph) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (`${current} ${word}`.length <= maxChars) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function renderSvgText(text, { x, y, width, height, fontSize, fontStyle, fill, align, verticalAlign, lineHeight = 1.3 }) {
  const lines = wrapLines(text, width, fontSize);
  if (lines.length === 0) return '';

  const step = fontSize * lineHeight;
  const totalHeight = lines.length * step;
  const weight = String(fontStyle || '').includes('bold') ? '700' : '400';
  const style = String(fontStyle || '').includes('italic') ? 'italic' : 'normal';

  let anchor = 'start';
  let textX = x;
  if (align === 'center') {
    anchor = 'middle';
    textX = x + width / 2;
  } else if (align === 'right') {
    anchor = 'end';
    textX = x + width;
  }

  let startY = y + fontSize;
  if (verticalAlign === 'middle' && height) {
    startY = y + (height - totalHeight) / 2 + fontSize * 0.85;
  }

  const tspans = lines
    .map((line, idx) => `<tspan x="${textX.toFixed(1)}" dy="${idx === 0 ? 0 : step.toFixed(1)}">${escapeXml(line || ' ')}</tspan>`)
    .join('');

  return `<text x="${textX.toFixed(1)}" y="${startY.toFixed(1)}" font-family='${FONT_FAMILY}' font-size="${fontSize}" font-weight="${weight}" font-style="${style}" fill="${escapeXml(fill)}" text-anchor="${anchor}">${tspans}</text>`;
}

/**
 * Pure vector SVG serializer for board objects.
 * Frames are emitted first so they sit behind all other shapes.
 */
export function buildBoardSvg(objects, bounds, { title = 'Mirro Board', background = '#ffffff' } = {}) {
  if (!objects || objects.length === 0 || !bounds) {
    throw new Error('Add at least one object before exporting.');
  }

  const ordered = [
    ...objects.filter((o) => o.type === 'frame'),
    ...objects.filter((o) => o.type !== 'frame'),
  ];

  const markers = new Map();
  const getMarkerId = (color) => {
    const key = color || '#374151';
    if (!markers.has(key)) {
      markers.set(key, `arrow-${markers.size}`);
    }
    return markers.get(key);
  };

  const body = [];

  for (const obj of ordered) {
    if (obj.type === 'frame') {
      const fill = obj.fill || 'rgba(241, 245, 249, 0.45)';
      const stroke = obj.stroke || '#94a3b8';
      body.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="10" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-dasharray="6 4" />`
      );
      body.push(
        `<text x="${obj.x + 10}" y="${obj.y - 8}" font-family='${FONT_FAMILY}' font-size="${obj.fontSize || 14}" font-weight="700" fill="#475569">${escapeXml(obj.text || 'Frame')}</text>`
      );
    } else if (obj.type === 'sticky') {
      body.push(
        `<rect x="${obj.x + 3}" y="${obj.y + 4}" width="${obj.width}" height="${obj.height}" rx="10" fill="rgba(15, 23, 42, 0.08)" />`
      );
      body.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="10" fill="${escapeXml(obj.fill)}" stroke="${escapeXml(obj.stroke || '#eab308')}" stroke-width="1.5" />`
      );
      body.push(
        renderSvgText(obj.text, {
          x: obj.x + 14,
          y: obj.y + 14,
          width: Math.max(40, obj.width - 28),
          height: Math.max(40, obj.height - 28),
          fontSize: obj.fontSize || 15,
          fill: '#1f2937',
          align: 'left',
          verticalAlign: 'top',
          lineHeight: 1.35,
        })
      );
    } else if (obj.type === 'rect') {
      body.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="${obj.text ? 10 : 8}" fill="${escapeXml(obj.fill)}" stroke="${escapeXml(obj.stroke || '#3b82f6')}" stroke-width="2" />`
      );
      if (obj.text) {
        body.push(
          renderSvgText(obj.text, {
            x: obj.x + 12,
            y: obj.y + 8,
            width: Math.max(40, obj.width - 24),
            height: Math.max(24, obj.height - 16),
            fontSize: obj.fontSize || 13,
            fontStyle: obj.fontStyle,
            fill: obj.textColor || '#1e293b',
            align: obj.align || 'center',
            verticalAlign: obj.verticalAlign || 'middle',
            lineHeight: 1.35,
          })
        );
      }
    } else if (obj.type === 'ellipse') {
      const cx = obj.x + obj.width / 2;
      const cy = obj.y + obj.height / 2;
      body.push(
        `<ellipse cx="${cx}" cy="${cy}" rx="${obj.width / 2}" ry="${obj.height / 2}" fill="${escapeXml(obj.fill)}" stroke="${escapeXml(obj.stroke || '#10b981')}" stroke-width="2" />`
      );
      if (obj.text) {
        body.push(
          renderSvgText(obj.text, {
            x: obj.x + 18,
            y: obj.y + 10,
            width: Math.max(40, obj.width - 36),
            height: Math.max(24, obj.height - 20),
            fontSize: obj.fontSize || 13,
            fontStyle: obj.fontStyle || 'bold',
            fill: obj.textColor || '#0f172a',
            align: obj.align || 'center',
            verticalAlign: obj.verticalAlign || 'middle',
            lineHeight: 1.3,
          })
        );
      }
    } else if (obj.type === 'text') {
      if (obj.bgFill) {
        body.push(
          `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height || 20}" rx="6" fill="${escapeXml(obj.bgFill)}" stroke="${escapeXml(obj.stroke || '#cbd5e1')}" stroke-width="1" />`
        );
      }
      body.push(
        renderSvgText(obj.text, {
          x: obj.bgFill ? obj.x + 4 : obj.x,
          y: obj.y,
          width: obj.bgFill ? Math.max(20, obj.width - 8) : obj.width,
          height: obj.height,
          fontSize: obj.fontSize || 18,
          fontStyle: obj.fontStyle,
          fill: obj.fill || '#111827',
          align: obj.align || 'left',
          verticalAlign: obj.verticalAlign || 'top',
          lineHeight: obj.bgFill ? 1.2 : 1.3,
        })
      );
    } else if (obj.type === 'connector') {
      const stroke = obj.stroke || '#374151';
      const markerId = getMarkerId(stroke);
      if (Array.isArray(obj.points) && obj.points.length >= 4) {
        const pairs = [];
        for (let i = 0; i < obj.points.length; i += 2) {
          pairs.push(`${obj.x + obj.points[i]},${obj.y + obj.points[i + 1]}`);
        }
        body.push(
          `<polyline points="${pairs.join(' ')}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#${markerId})" />`
        );
      } else {
        const x2 = obj.x + obj.width;
        const y2 = obj.y + obj.height;
        body.push(
          `<line x1="${obj.x}" y1="${obj.y}" x2="${x2}" y2="${y2}" stroke="${escapeXml(stroke)}" stroke-width="2" marker-end="url(#${markerId})" />`
        );
      }
    }
  }

  const defs =
    markers.size > 0
      ? `<defs>${[...markers.entries()]
          .map(
            ([color, id]) =>
              `<marker id="${id}" markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto"><polygon points="0 0, 9 3.5, 0 7" fill="${escapeXml(color)}" /></marker>`
          )
          .join('')}</defs>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  ${defs}
  <rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="${escapeXml(background)}" />
  ${body.join('\n  ')}
</svg>`;
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl, fileName) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function resolveExportBounds({ stage, objects, scope }) {
  if (scope === 'viewport') {
    return getViewportWorldRect(stage, 0);
  }
  const bounds = getObjectsBounds(objects, 48);
  if (!bounds) {
    throw new Error('Add at least one object before exporting.');
  }
  return bounds;
}

function computeSafePixelRatio(width, height, preferred = 2) {
  if (width <= 0 || height <= 0) return 1;
  const sideRatio = Math.min(MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height);
  const areaRatio = Math.sqrt(MAX_CANVAS_AREA / (width * height));
  return Math.max(0.25, Math.min(preferred, sideRatio, areaRatio));
}

/**
 * Renders the full board (or current viewport) from Konva to a crisp PNG data URL.
 * Temporarily reveals culled nodes and adds a solid white backdrop, then restores everything.
 */
export function renderBoardToPngDataUrl({
  stage,
  objectLayer,
  activeLayer,
  overlayLayer,
  nodesMap,
  objects,
  scope = 'all',
  background = '#ffffff',
  preferredPixelRatio = 2,
}) {
  const bounds = resolveExportBounds({ stage, objects, scope });
  const pixelRatio = computeSafePixelRatio(bounds.width, bounds.height, preferredPixelRatio);

  // Snapshot stage state so we restore the exact view after export
  const prevPos = stage.position();
  const prevScale = stage.scale();
  const prevOverlayVisible = overlayLayer ? overlayLayer.visible() : true;
  const prevActiveVisible = activeLayer ? activeLayer.visible() : true;
  const prevNodeVis = new Map();

  for (const [id, node] of nodesMap.entries()) {
    prevNodeVis.set(id, node.visible());
    if (scope === 'all' && !node.visible()) {
      node.visible(true);
    }
  }
  // Always ensure LOD-hidden text is visible in exported PNG/PDF images
  applyLodVisibility(nodesMap, true);

  const bgLayer = new Konva.Layer({ listening: false });
  bgLayer.add(
    new Konva.Rect({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      fill: background,
      perfectDrawEnabled: false,
      shadowForStrokeEnabled: false,
    })
  );
  stage.add(bgLayer);
  bgLayer.moveToBottom();

  if (overlayLayer) overlayLayer.visible(false);
  if (activeLayer) activeLayer.visible(true);

  let dataUrl;
  try {
    stage.scale({ x: 1, y: 1 });
    stage.position({ x: 0, y: 0 });
    // Synchronous draw guarantees background rect & un-culled nodes are painted before capture
    stage.draw();

    dataUrl = stage.toDataURL({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      pixelRatio,
      mimeType: 'image/png',
    });
  } finally {
    bgLayer.destroy();
    stage.scale(prevScale);
    stage.position(prevPos);
    if (overlayLayer) overlayLayer.visible(prevOverlayVisible);
    if (activeLayer) activeLayer.visible(prevActiveVisible);
    const restoreShowText = (prevScale?.x || 1) >= 0.35;
    applyLodVisibility(nodesMap, restoreShowText);
    for (const [id, wasVisible] of prevNodeVis.entries()) {
      const node = nodesMap.get(id);
      if (node) node.visible(wasVisible);
    }
    objectLayer.batchDraw();
    overlayLayer?.batchDraw();
  }

  return { dataUrl, bounds, pixelRatio };
}

export function exportBoardAsPng(options) {
  const { title = 'mirro-board' } = options;
  const { dataUrl } = renderBoardToPngDataUrl(options);
  downloadDataUrl(dataUrl, `${sanitizeFileName(title)}.png`);
}

export function exportBoardAsSvg({ stage, objects, title = 'mirro-board', scope = 'all' }) {
  const bounds = resolveExportBounds({ stage, objects, scope });
  const svg = buildBoardSvg(objects, bounds, { title });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, `${sanitizeFileName(title)}.svg`);
}

export async function exportBoardAsPdf(options) {
  const { title = 'mirro-board' } = options;
  const { dataUrl, bounds } = renderBoardToPngDataUrl(options);

  // Lazy-load jspdf so initial bundle stays lean
  const { jsPDF } = await import('jspdf');
  const orientation = bounds.width >= bounds.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: [Math.max(200, bounds.width), Math.max(200, bounds.height)],
  });

  pdf.addImage(dataUrl, 'PNG', 0, 0, bounds.width, bounds.height, undefined, 'FAST');
  pdf.save(`${sanitizeFileName(title)}.pdf`);
}
