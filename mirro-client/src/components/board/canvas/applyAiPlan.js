import * as Y from 'yjs';
import { LOCAL_ORIGIN } from './constants';

/**
 * Applies an AI facilitator JSON plan inside ONE LOCAL_ORIGIN transaction so
 * a single Ctrl+Z reverts every created and moved object for all connected browsers.
 * Returns { createdObjectIds, previousStates } for server-side "Undo AI job" fallback.
 */
export function applyAiPlanToYDoc(ydoc, yObjects, plan, userId = null) {
  const ops = Array.isArray(plan?.ops) ? plan.ops : [];
  const createdObjectIds = [];
  const previousStates = {};

  ydoc.transact(() => {
    const now = Date.now();

    for (const op of ops) {
      if (op.op === 'create' && op.object && typeof op.object === 'object') {
        const obj = op.object;
        const id = crypto.randomUUID();
        const yObj = new Y.Map();

        const rawW = obj.w ?? obj.width;
        const rawH = obj.h ?? obj.height;
        const parsedW = rawW !== undefined && rawW !== null ? Number(rawW) : NaN;
        const parsedH = rawH !== undefined && rawH !== null ? Number(rawH) : NaN;
        const fallbackW = obj.type === 'connector' ? 0 : 180;
        const fallbackH = obj.type === 'connector' ? 0 : 120;

        yObj.set('id', id);
        yObj.set('type', obj.type || 'rect');
        yObj.set('x', Math.round(Number(obj.x) || 0));
        yObj.set('y', Math.round(Number(obj.y) || 0));
        // Preserve exact 0 and negative values for horizontal/vertical/reverse connectors
        yObj.set('width', Number.isFinite(parsedW) ? Math.round(parsedW) : fallbackW);
        yObj.set('height', Number.isFinite(parsedH) ? Math.round(parsedH) : fallbackH);
        yObj.set('fill', obj.fill ?? '');
        yObj.set('stroke', obj.stroke ?? '');
        yObj.set('text', typeof obj.text === 'string' ? obj.text : '');
        yObj.set('fontSize', Number(obj.fontSize) || 15);
        if (obj.align) yObj.set('align', obj.align);
        if (obj.verticalAlign) yObj.set('verticalAlign', obj.verticalAlign);
        if (obj.fontStyle) yObj.set('fontStyle', obj.fontStyle);
        if (obj.textColor) yObj.set('textColor', obj.textColor);
        if (obj.bgFill) yObj.set('bgFill', obj.bgFill);
        if (Array.isArray(obj.points) && obj.points.length >= 4) yObj.set('points', obj.points);
        yObj.set('createdBy', userId);
        yObj.set('updatedAt', now);

        yObjects.set(id, yObj);
        createdObjectIds.push(id);
      } else if (op.op === 'update' && op.id && op.patch && typeof op.patch === 'object') {
        const yObj = yObjects.get(op.id);
        if (!(yObj instanceof Y.Map)) continue;

        if (!previousStates[op.id]) {
          previousStates[op.id] = {};
        }

        for (const [rawKey, value] of Object.entries(op.patch)) {
          if (rawKey === 'id') continue;
          const key = rawKey === 'w' ? 'width' : rawKey === 'h' ? 'height' : rawKey;
          if (!(key in previousStates[op.id])) {
            previousStates[op.id][key] = yObj.get(key);
          }
          yObj.set(key, value);
        }
        yObj.set('updatedAt', now);
      }
    }
  }, LOCAL_ORIGIN);

  return { createdObjectIds, previousStates };
}
