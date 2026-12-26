const PIN_PREFIX = 'pin:';

export function formatPinObjectId(x, y) {
  return `${PIN_PREFIX}${Math.round(x)}:${Math.round(y)}`;
}

export function parsePinObjectId(objectId) {
  if (typeof objectId !== 'string' || !objectId.startsWith(PIN_PREFIX)) {
    return null;
  }
  const [rawX, rawY] = objectId.slice(PIN_PREFIX.length).split(':');
  const x = Number(rawX);
  const y = Number(rawY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}
