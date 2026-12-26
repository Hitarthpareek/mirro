export function normalizeRect(start, end) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  return { x, y, width, height };
}

export function rectsIntersect(a, b) {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

export function getNodeWorldBox(node, relativeTo) {
  return node.getClientRect({ relativeTo });
}

/**
 * Pure-math world bounding box for any board object (no Konva getClientRect layout cost).
 * Used for viewport culling across 2,000+ objects and fast export bounds calculation.
 */
export function getDataWorldBox(data) {
  if (!data) return { x: 0, y: 0, width: 0, height: 0 };

  if (data.type === 'connector') {
    if (Array.isArray(data.points) && data.points.length >= 4) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < data.points.length; i += 2) {
        const px = data.x + data.points[i];
        const py = data.y + data.points[i + 1];
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      return {
        x: minX - 10,
        y: minY - 10,
        width: maxX - minX + 20,
        height: maxY - minY + 20,
      };
    }
    const x1 = data.x;
    const y1 = data.y;
    const x2 = data.x + data.width;
    const y2 = data.y + data.height;
    return {
      x: Math.min(x1, x2) - 10,
      y: Math.min(y1, y2) - 10,
      width: Math.abs(x2 - x1) + 20,
      height: Math.abs(y2 - y1) + 20,
    };
  }

  if (data.type === 'frame') {
    return {
      x: data.x - 4,
      y: data.y - 28,
      width: data.width + 8,
      height: data.height + 32,
    };
  }

  if (data.type === 'sticky') {
    return {
      x: data.x,
      y: data.y,
      width: data.width + 4,
      height: data.height + 5,
    };
  }

  return {
    x: data.x,
    y: data.y,
    width: data.width,
    height: data.height,
  };
}

/**
 * Computes the visible world-space rectangle of a Konva stage with optional padding.
 */
export function getViewportWorldRect(stage, paddingPx = 160) {
  const scale = stage.scaleX() || 1;
  const pad = paddingPx / scale;
  const left = -stage.x() / scale;
  const top = -stage.y() / scale;
  const width = stage.width() / scale;
  const height = stage.height() / scale;

  return {
    x: left - pad,
    y: top - pad,
    width: width + pad * 2,
    height: height + pad * 2,
  };
}

/**
 * Computes the union bounding box of a list of board object data records.
 */
export function getObjectsBounds(objects, padding = 48) {
  if (!objects || objects.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const box = getDataWorldBox(obj);
    if (box.x < minX) minX = box.x;
    if (box.y < minY) minY = box.y;
    if (box.x + box.width > maxX) maxX = box.x + box.width;
    if (box.y + box.height > maxY) maxY = box.y + box.height;
  }

  if (!Number.isFinite(minX)) return null;

  return {
    x: Math.floor(minX - padding),
    y: Math.floor(minY - padding),
    width: Math.ceil(maxX - minX + padding * 2),
    height: Math.ceil(maxY - minY + padding * 2),
  };
}
