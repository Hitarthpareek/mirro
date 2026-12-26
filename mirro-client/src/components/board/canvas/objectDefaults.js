import * as Y from 'yjs';

const OBJECT_DEFAULTS = {
  sticky: {
    width: 190,
    height: 150,
    fill: '#fef08a',
    stroke: '#eab308',
    text: 'New sticky note',
    fontSize: 15,
  },
  rect: {
    width: 180,
    height: 120,
    fill: '#dbeafe',
    stroke: '#3b82f6',
    text: '',
    fontSize: 15,
  },
  ellipse: {
    width: 160,
    height: 120,
    fill: '#d1fae5',
    stroke: '#10b981',
    text: '',
    fontSize: 15,
  },
  text: {
    width: 220,
    height: 40,
    fill: '#111827',
    stroke: '',
    text: 'Double-click to edit',
    fontSize: 22,
  },
  connector: {
    width: 160,
    height: 2,
    fill: '',
    stroke: '#374151',
    text: '',
    fontSize: 14,
  },
  frame: {
    width: 420,
    height: 300,
    fill: 'rgba(241, 245, 249, 0.45)',
    stroke: '#94a3b8',
    text: 'Frame',
    fontSize: 14,
  },
};

export function createObjectYMap(type, { x, y, createdBy = null } = {}) {
  const defaults = OBJECT_DEFAULTS[type];
  if (!defaults) {
    throw new Error(`Unsupported object type: ${type}`);
  }

  const id = crypto.randomUUID();
  const yObj = new Y.Map();

  yObj.set('id', id);
  yObj.set('type', type);
  yObj.set('x', Math.round(x - defaults.width / 2));
  yObj.set('y', Math.round(y - defaults.height / 2));
  yObj.set('width', defaults.width);
  yObj.set('height', defaults.height);
  yObj.set('fill', defaults.fill);
  yObj.set('stroke', defaults.stroke);
  yObj.set('text', defaults.text);
  yObj.set('fontSize', defaults.fontSize);
  yObj.set('createdBy', createdBy);
  yObj.set('updatedAt', Date.now());

  return { id, yObj };
}

export function readObjectFromYMap(yObj) {
  if (!(yObj instanceof Y.Map)) return null;
  const id = yObj.get('id');
  const type = yObj.get('type');
  if (!id || !OBJECT_DEFAULTS[type]) return null;

  const rawW = yObj.get('width');
  const rawH = yObj.get('height');
  const width =
    rawW !== undefined && rawW !== null && Number.isFinite(Number(rawW))
      ? Number(rawW)
      : OBJECT_DEFAULTS[type].width;
  const height =
    rawH !== undefined && rawH !== null && Number.isFinite(Number(rawH))
      ? Number(rawH)
      : OBJECT_DEFAULTS[type].height;

  return {
    id,
    type,
    x: Number(yObj.get('x')) || 0,
    y: Number(yObj.get('y')) || 0,
    width,
    height,
    fill: yObj.get('fill') || OBJECT_DEFAULTS[type].fill,
    stroke: yObj.get('stroke') ?? OBJECT_DEFAULTS[type].stroke,
    text: typeof yObj.get('text') === 'string' ? yObj.get('text') : '',
    fontSize: Number(yObj.get('fontSize')) || OBJECT_DEFAULTS[type].fontSize,
    align: yObj.get('align') || 'left',
    verticalAlign: yObj.get('verticalAlign') || 'top',
    fontStyle: yObj.get('fontStyle') || 'normal',
    textColor: yObj.get('textColor') || '',
    bgFill: yObj.get('bgFill') || '',
    points: Array.isArray(yObj.get('points')) ? yObj.get('points') : null,
  };
}

export function getViewportCenterWorld(stage) {
  const scale = stage.scaleX() || 1;
  return {
    x: (stage.width() / 2 - stage.x()) / scale,
    y: (stage.height() / 2 - stage.y()) / scale,
  };
}
