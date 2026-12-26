import * as Y from 'yjs';
import { LOCAL_ORIGIN } from './constants.js';
import { getObjectsBounds } from './geometry.js';

export const BOARD_TEMPLATES = [
  {
    id: 'retro',
    name: 'Sprint Retrospective',
    description:
      'Four color-coded columns for what went well, what needs work, questions & ideas, and concrete action items.',
    badge: '4 columns · 16 items',
    swatches: ['#22c55e', '#f43f5e', '#eab308', '#3b82f6'],
  },
  {
    id: 'user-journey',
    name: 'User Journey Map',
    description:
      'Five connected stages across Awareness, Onboarding, First Use, Retention, and Advocacy with Actions, Thoughts, Pain Points, and Opportunities.',
    badge: '5 stages · 35 items',
    swatches: ['#3b82f6', '#f59e0b', '#f43f5e', '#10b981'],
  },
];

function makeItem({ type, x, y, width, height, fill = '', stroke = '', text = '', fontSize = 15, align = 'left', verticalAlign = 'top', fontStyle = 'normal' }) {
  return {
    type,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    fill,
    stroke,
    text,
    fontSize,
    align,
    verticalAlign,
    fontStyle,
  };
}

function buildRetroItems() {
  const items = [];
  const colW = 280;
  const colH = 620;
  const gap = 36;
  const stickyW = 240;
  const stickyH = 128;
  const stickyGap = 18;

  items.push(
    makeItem({
      type: 'text',
      x: 0,
      y: -92,
      width: 680,
      height: 44,
      fill: '#0f172a',
      text: 'Sprint Retrospective',
      fontSize: 32,
      fontStyle: 'bold',
    }),
    makeItem({
      type: 'text',
      x: 0,
      y: -48,
      width: 720,
      height: 28,
      fill: '#64748b',
      text: 'Add stickies to each column, cluster themes, and commit to owners below.',
      fontSize: 15,
    })
  );

  const columns = [
    {
      title: 'What went well',
      frameFill: 'rgba(220, 252, 231, 0.45)',
      frameStroke: '#22c55e',
      stickyFill: '#bbf7d0',
      stickyStroke: '#16a34a',
      notes: [
        'Smooth release with zero rollbacks',
        'Fast code review turnaround',
        'Add a win from this sprint...',
      ],
    },
    {
      title: "What didn't go well",
      frameFill: 'rgba(255, 228, 230, 0.45)',
      frameStroke: '#f43f5e',
      stickyFill: '#fecdd3',
      stickyStroke: '#e11d48',
      notes: [
        'QA started late on day 8',
        'Scope changed mid-sprint',
        'Add a friction point...',
      ],
    },
    {
      title: 'Questions & Ideas',
      frameFill: 'rgba(254, 249, 195, 0.45)',
      frameStroke: '#eab308',
      stickyFill: '#fef08a',
      stickyStroke: '#ca8a04',
      notes: [
        'Should we add automated smoke tests?',
        'Try smaller PRs next sprint',
      ],
    },
    {
      title: 'Action items',
      frameFill: 'rgba(219, 234, 254, 0.45)',
      frameStroke: '#3b82f6',
      stickyFill: '#bfdbfe',
      stickyStroke: '#2563eb',
      notes: [
        '[Owner] Kick off QA on day 5',
        '[Owner] Freeze sprint scope after planning',
      ],
    },
  ];

  columns.forEach((col, i) => {
    const colX = i * (colW + gap);
    items.push(
      makeItem({
        type: 'frame',
        x: colX,
        y: 20,
        width: colW,
        height: colH,
        fill: col.frameFill,
        stroke: col.frameStroke,
        text: col.title,
        fontSize: 16,
      })
    );

    col.notes.forEach((note, idx) => {
      items.push(
        makeItem({
          type: 'sticky',
          x: colX + (colW - stickyW) / 2,
          y: 44 + idx * (stickyH + stickyGap),
          width: stickyW,
          height: stickyH,
          fill: col.stickyFill,
          stroke: col.stickyStroke,
          text: note,
          fontSize: 14,
        })
      );
    });
  });

  return items;
}

function buildUserJourneyItems() {
  const items = [];
  const labelW = 140;
  const stageW = 240;
  const stageGap = 32;
  const rowH = 124;
  const rowGap = 20;
  const headerTop = 20;

  const stages = [
    {
      name: '1. Awareness',
      actions: 'Discovers product via search or referral',
      thoughts: 'Could this solve my team workflow?',
      pain: 'Hard to compare features quickly',
      opportunity: 'Add clear 1-minute product tour',
    },
    {
      name: '2. Onboarding',
      actions: 'Signs up and creates first board',
      thoughts: 'Setup feels fast and familiar',
      pain: 'Blank canvas feels intimidating',
      opportunity: 'Prompt starter templates on create',
    },
    {
      name: '3. First Use',
      actions: 'Adds stickies & shares with a teammate',
      thoughts: 'Realtime updates feel instant!',
      pain: 'Finding export & history buttons',
      opportunity: 'Highlight top bar actions gently',
    },
    {
      name: '4. Retention',
      actions: 'Runs weekly retro with the team',
      thoughts: 'Saves time during meetings',
      pain: 'Keeping track of action items',
      opportunity: 'Send summary digest notifications',
    },
    {
      name: '5. Advocacy',
      actions: 'Invites other squads & shares links',
      thoughts: 'Easy to recommend to peers',
      pain: 'No org-wide template library yet',
      opportunity: 'Allow saving custom team templates',
    },
  ];

  const rows = [
    { key: 'actions', label: 'Actions', fill: '#dbeafe', stroke: '#3b82f6' },
    { key: 'thoughts', label: 'Thoughts', fill: '#fef08a', stroke: '#eab308' },
    { key: 'pain', label: 'Pain points', fill: '#fecdd3', stroke: '#f43f5e' },
    { key: 'opportunity', label: 'Opportunities', fill: '#bbf7d0', stroke: '#16a34a' },
  ];

  const frameH = rows.length * rowH + (rows.length - 1) * rowGap + 44;

  items.push(
    makeItem({
      type: 'text',
      x: 0,
      y: -92,
      width: 720,
      height: 44,
      fill: '#0f172a',
      text: 'User Journey Map',
      fontSize: 32,
      fontStyle: 'bold',
    }),
    makeItem({
      type: 'text',
      x: 0,
      y: -48,
      width: 760,
      height: 28,
      fill: '#64748b',
      text: 'Persona: Product Lead · Goal: Move weekly planning onto a shared Mirro board',
      fontSize: 15,
    })
  );

  // Left-side swimlane labels
  rows.forEach((row, rIdx) => {
    const ry = headerTop + 22 + rIdx * (rowH + rowGap);
    items.push(
      makeItem({
        type: 'text',
        x: 0,
        y: ry,
        width: labelW - 16,
        height: rowH,
        fill: '#334155',
        text: row.label,
        fontSize: 15,
        fontStyle: 'bold',
        align: 'right',
        verticalAlign: 'middle',
      })
    );
  });

  // Stage frames, connecting arrows, and swimlane stickies
  stages.forEach((stage, sIdx) => {
    const sx = labelW + sIdx * (stageW + stageGap);

    items.push(
      makeItem({
        type: 'frame',
        x: sx,
        y: headerTop,
        width: stageW,
        height: frameH,
        fill: 'rgba(241, 245, 249, 0.45)',
        stroke: '#94a3b8',
        text: stage.name,
        fontSize: 15,
      })
    );

    if (sIdx < stages.length - 1) {
      items.push(
        makeItem({
          type: 'connector',
          x: sx + stageW + 4,
          y: headerTop - 14,
          width: stageGap - 8,
          height: 0,
          stroke: '#64748b',
        })
      );
    }

    rows.forEach((row, rIdx) => {
      const sy = headerTop + 22 + rIdx * (rowH + rowGap);
      items.push(
        makeItem({
          type: 'sticky',
          x: sx + 16,
          y: sy,
          width: stageW - 32,
          height: rowH,
          fill: row.fill,
          stroke: row.stroke,
          text: stage[row.key],
          fontSize: 14,
        })
      );
    });
  });

  return items;
}

export function buildTemplateItems(templateId) {
  if (templateId === 'retro') return buildRetroItems();
  if (templateId === 'user-journey') return buildUserJourneyItems();
  throw new Error(`Unknown template: ${templateId}`);
}

/**
 * Inserts a template centered on `center` inside one LOCAL_ORIGIN Yjs transaction
 * so a single Ctrl+Z reverts the entire template cleanly for all connected users.
 */
export function insertTemplateToYDoc(ydoc, yObjects, templateId, center = { x: 0, y: 0 }, createdBy = null) {
  const rawItems = buildTemplateItems(templateId);
  const rawBounds = getObjectsBounds(rawItems, 0);
  const offsetX = Math.round(center.x - (rawBounds.x + rawBounds.width / 2));
  const offsetY = Math.round(center.y - (rawBounds.y + rawBounds.height / 2));

  const createdIds = [];
  const positioned = [];
  const now = Date.now();

  ydoc.transact(() => {
    for (const item of rawItems) {
      const id = crypto.randomUUID();
      const x = item.x + offsetX;
      const y = item.y + offsetY;
      const yObj = new Y.Map();

      yObj.set('id', id);
      yObj.set('type', item.type);
      yObj.set('x', x);
      yObj.set('y', y);
      yObj.set('width', item.width);
      yObj.set('height', item.height);
      yObj.set('fill', item.fill);
      yObj.set('stroke', item.stroke);
      yObj.set('text', item.text);
      yObj.set('fontSize', item.fontSize);
      if (item.align && item.align !== 'left') yObj.set('align', item.align);
      if (item.verticalAlign && item.verticalAlign !== 'top') yObj.set('verticalAlign', item.verticalAlign);
      if (item.fontStyle && item.fontStyle !== 'normal') yObj.set('fontStyle', item.fontStyle);
      yObj.set('createdBy', createdBy);
      yObj.set('updatedAt', now);

      yObjects.set(id, yObj);
      createdIds.push(id);
      positioned.push({ ...item, id, x, y });
    }
  }, LOCAL_ORIGIN);

  return {
    createdIds,
    bounds: getObjectsBounds(positioned, 60),
  };
}
