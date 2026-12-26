const { AppError } = require('../../../shared/utils/appError');

const ALLOWED_OBJECT_TYPES = ['sticky', 'rect', 'ellipse', 'text', 'connector', 'frame'];

const DEFAULT_OBJECT_STYLE = {
  sticky: { width: 190, height: 150, fill: '#fef08a', stroke: '#eab308', text: '', fontSize: 15 },
  rect: { width: 180, height: 120, fill: '#dbeafe', stroke: '#3b82f6', text: '', fontSize: 15 },
  ellipse: { width: 160, height: 120, fill: '#d1fae5', stroke: '#10b981', text: '', fontSize: 15 },
  text: { width: 220, height: 40, fill: '#111827', stroke: '', text: '', fontSize: 22 },
  connector: { width: 160, height: 2, fill: '', stroke: '#374151', text: '', fontSize: 14 },
  frame: { width: 420, height: 300, fill: 'rgba(241, 245, 249, 0.45)', stroke: '#94a3b8', text: 'Frame', fontSize: 14 },
};

function toFiniteNumber(value, fallback, fieldName) {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError(`${fieldName} must be a finite number`, 400, 'VALIDATION_ERROR');
  }
  return value;
}

function validateCreateObjectInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Request body must be a JSON object', 400, 'VALIDATION_ERROR');
  }

  const { type, x, y, w, h, width, height, text, ...extra } = body;

  if (typeof type !== 'string' || !ALLOWED_OBJECT_TYPES.includes(type)) {
    throw new AppError(
      `type must be one of: ${ALLOWED_OBJECT_TYPES.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const defaults = DEFAULT_OBJECT_STYLE[type];
  const resolvedW = w !== undefined ? w : width;
  const resolvedH = h !== undefined ? h : height;

  if (text !== undefined && typeof text !== 'string') {
    throw new AppError('text must be a string', 400, 'VALIDATION_ERROR');
  }

  return {
    type,
    x: toFiniteNumber(x, 0, 'x'),
    y: toFiniteNumber(y, 0, 'y'),
    width: toFiniteNumber(resolvedW, defaults.width, 'w'),
    height: toFiniteNumber(resolvedH, defaults.height, 'h'),
    text: text !== undefined ? text : defaults.text,
    fill: extra.fill !== undefined ? extra.fill : defaults.fill,
    stroke: extra.stroke !== undefined ? extra.stroke : defaults.stroke,
    fontSize: extra.fontSize !== undefined ? toFiniteNumber(extra.fontSize, defaults.fontSize, 'fontSize') : defaults.fontSize,
    extra,
  };
}

function validateUpdateObjectInput(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Request body must be a JSON object', 400, 'VALIDATION_ERROR');
  }

  const entries = Object.entries(body).filter(([key]) => key !== 'id');
  if (entries.length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'VALIDATION_ERROR');
  }

  const patch = {};

  for (const [key, value] of entries) {
    if (key === 'type') {
      if (typeof value !== 'string' || !ALLOWED_OBJECT_TYPES.includes(value)) {
        throw new AppError(
          `type must be one of: ${ALLOWED_OBJECT_TYPES.join(', ')}`,
          400,
          'VALIDATION_ERROR'
        );
      }
      patch.type = value;
    } else if (key === 'x' || key === 'y' || key === 'fontSize') {
      patch[key] = toFiniteNumber(value, 0, key);
    } else if (key === 'w' || key === 'width') {
      patch.width = toFiniteNumber(value, 0, key);
    } else if (key === 'h' || key === 'height') {
      patch.height = toFiniteNumber(value, 0, key);
    } else if (key === 'text') {
      if (typeof value !== 'string') {
        throw new AppError('text must be a string', 400, 'VALIDATION_ERROR');
      }
      patch.text = value;
    } else {
      // Preserve any extra CRDT properties sent by tests (e.g. fill, stroke, from, to, points)
      patch[key] = value;
    }
  }

  return patch;
}

function serializeObject(id, yObj) {
  const raw = yObj.toJSON();
  const { width, height, ...rest } = raw;
  const resolvedWidth = width ?? rest.w;
  const resolvedHeight = height ?? rest.h;

  return {
    ...rest,
    id: rest.id || id,
    ...(resolvedWidth !== undefined ? { w: resolvedWidth } : {}),
    ...(resolvedHeight !== undefined ? { h: resolvedHeight } : {}),
  };
}

module.exports = {
  ALLOWED_OBJECT_TYPES,
  validateCreateObjectInput,
  validateUpdateObjectInput,
  serializeObject,
};
