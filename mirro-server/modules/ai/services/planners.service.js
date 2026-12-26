const { AppError } = require('../../../shared/utils/appError');
const { generateJsonWithGemini } = require('./llm.service');
const {
  NODE_KIND_STYLE,
  layoutSummaryFrame,
  layoutClusters,
  layoutDiagram,
} = require('../utils/layout.util');

const VALID_KINDS = Object.keys(NODE_KIND_STYLE);

// 1. Summary
async function planSummary({ objects, prompt, viewportCenter }) {
  const meaningful = objects.filter((o) => o.text && o.text.trim());
  if (meaningful.length === 0) {
    throw new AppError('Add at least one sticky, text, or labeled frame before summarizing', 400, 'EMPTY_BOARD');
  }

  const contextLines = meaningful.map((o) => `[${o.type}] ${o.text.trim()}`).join('\n');

  const result = await generateJsonWithGemini({
    systemPrompt:
      'You are an AI facilitator for a collaborative whiteboard. Summarize the board items concisely into short bullet points. Respond ONLY with JSON: {"title": string, "summary": string}.',
    userPrompt: `${prompt ? `Focus: ${prompt}\n\n` : ''}Board contents:\n${contextLines}`,
  });

  const summaryText = typeof result?.summary === 'string' && result.summary.trim()
    ? result.summary.trim().slice(0, 1200)
    : 'Summary unavailable.';

  const plan = layoutSummaryFrame(objects, summaryText, viewportCenter);
  return {
    summary: result?.title ? `${result.title}` : `Summarized ${meaningful.length} board items`,
    plan,
  };
}

// 2. Clustering
async function planClusters({ objects, prompt, viewportCenter }) {
  const stickies = objects.filter((o) => o.type === 'sticky');
  if (stickies.length < 2) {
    throw new AppError('Add at least 2 sticky notes to cluster them', 400, 'NOT_ENOUGH_STICKIES');
  }

  const stickyMap = new Map(stickies.map((s) => [s.id, s]));
  const stickyInput = stickies.map((s) => ({
    id: s.id,
    text: s.text?.trim() || '(empty sticky)',
  }));

  const result = await generateJsonWithGemini({
    systemPrompt:
      'You group whiteboard sticky notes into 2 to 6 clear thematic clusters. Every sticky ID must appear in exactly one cluster. Respond ONLY with JSON: {"clusters": [{"title": string, "stickyIds": [string]}]}.',
    userPrompt: `${prompt ? `Grouping hint: ${prompt}\n\n` : ''}Stickies:\n${JSON.stringify(stickyInput, null, 2)}`,
  });

  const rawClusters = Array.isArray(result?.clusters) ? result.clusters : [];
  const used = new Set();
  const cleanClusters = [];

  for (const c of rawClusters) {
    if (!c || !Array.isArray(c.stickyIds)) continue;
    const ids = c.stickyIds.filter((id) => stickyMap.has(id) && !used.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => used.add(id));
    cleanClusters.push({
      title: String(c.title || 'Group').slice(0, 60),
      stickyIds: ids,
    });
  }

  const leftovers = stickies.map((s) => s.id).filter((id) => !used.has(id));
  if (leftovers.length > 0) {
    cleanClusters.push({ title: cleanClusters.length > 0 ? 'Other' : 'Ideas', stickyIds: leftovers });
  }

  const plan = layoutClusters(cleanClusters, stickyMap, viewportCenter);
  return {
    summary: `Grouped ${stickies.length} stickies into ${cleanClusters.length} clusters`,
    plan,
  };
}

// 3. Text to Diagram (gives Gemini our semantic canvas design system — code computes layout!)
async function planDiagram({ objects, prompt, viewportCenter }) {
  if (!prompt || !prompt.trim()) {
    throw new AppError('Provide a prompt describing the diagram to generate', 400, 'VALIDATION_ERROR');
  }

  const existingSummary = objects
    .filter((o) => o.text && o.text.trim())
    .slice(0, 12)
    .map((o) => `[${o.type}] ${o.text.trim().slice(0, 40)}`)
    .join(', ');

  const systemPrompt = [
    'You design clean, executive-ready architecture & workflow diagrams for the Mirro whiteboard canvas.',
    'Do NOT output pixel coordinates — the server lays out every lane frame, node, and orthogonal arrow automatically.',
    'CRITICAL BOARD RULE: Organize the diagram into 2 to 4 ORDERED, STRICTLY DISJOINT "lanes" (columns from left to right when direction="LR", or rows top to bottom when direction="TB").',
    'Every node MUST belong to the exact lane matching its stage in the flow (e.g. Client -> Gateway/API -> Services -> Data/Storage). NEVER put an end/output node inside the Client lane!',
    'Every lane becomes a crisp uniform dashed frame; keep 1-4 nodes per lane.',
    'Choose meaningful node "kind" values:',
    '- "start" / "end": green ellipse (entry/exit points)',
    '- "user" / "external": cyan ellipse (actors, browsers, third-party APIs)',
    '- "process" / "step": blue rounded rect (workflow steps)',
    '- "service" / "api": indigo rounded rect (load balancers, APIs, backend services)',
    '- "decision": amber rounded rect (branching checks)',
    '- "data" / "db": purple rounded rect (databases, caches, queues)',
    '- "error" / "warning": rose rounded rect (failure/retry paths)',
    'Keep "label" short (2-4 words) and add an optional crisp "subtitle" (2-4 words, e.g. "Base62 + TTL" or "PostgreSQL Primary").',
    'Keep edges clean and mostly forward from lane i to lane i+1 (or within the same lane). Avoid redundant back-edges when a short label like "Read / Write" or "Hit / Miss" suffices.',
    'Put 0-2 brief architectural assumptions or tips in "notes" (rendered as yellow stickies cleanly below the diagram).',
    'Respond ONLY with JSON matching the schema.',
  ].join('\n');

  const userPrompt = `${existingSummary ? `Existing board context: ${existingSummary}\n\n` : ''}Create a well-structured diagram for:\n${prompt.trim()}`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      direction: { type: 'STRING', enum: ['LR', 'TB'] },
      lanes: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            title: { type: 'STRING' },
          },
          required: ['id', 'title'],
        },
      },
      nodes: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            id: { type: 'STRING' },
            label: { type: 'STRING' },
            subtitle: { type: 'STRING', nullable: true },
            kind: { type: 'STRING', enum: VALID_KINDS.filter((k) => k !== 'note') },
            laneId: { type: 'STRING' },
          },
          required: ['id', 'label', 'kind', 'laneId'],
        },
      },
      edges: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            from: { type: 'STRING' },
            to: { type: 'STRING' },
            label: { type: 'STRING', nullable: true },
          },
          required: ['from', 'to'],
        },
      },
      notes: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    },
    required: ['title', 'direction', 'lanes', 'nodes', 'edges'],
  };

  const result = await generateJsonWithGemini({
    systemPrompt,
    userPrompt,
    responseSchema,
    maxOutputTokens: 4096,
  });

  const rawNodes = Array.isArray(result?.nodes) ? result.nodes : [];
  const seenIds = new Set();
  const nodes = [];
  for (const n of rawNodes.slice(0, 14)) {
    const id = String(n?.id || `n${nodes.length + 1}`).trim();
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);

    const rawKind = typeof n?.kind === 'string' ? n.kind.toLowerCase().trim() : '';
    const fallbackKind = n?.shape === 'ellipse' ? 'start' : 'process';
    const kind = VALID_KINDS.includes(rawKind) ? rawKind : fallbackKind;

    nodes.push({
      id,
      label: String(n?.label || id).trim().slice(0, 80),
      subtitle: typeof n?.subtitle === 'string' ? n.subtitle.trim().slice(0, 60) : '',
      kind,
      laneId: n?.laneId ? String(n.laneId).trim() : n?.groupId ? String(n.groupId).trim() : null,
    });
  }

  if (nodes.length === 0) {
    throw new AppError('Could not generate any diagram nodes for this prompt', 502, 'AI_INVALID_RESPONSE');
  }

  const rawLanes = Array.isArray(result?.lanes)
    ? result.lanes
    : Array.isArray(result?.groups)
      ? result.groups
      : [];
  const lanes = rawLanes
    .filter((l) => l && l.id && l.title)
    .slice(0, 6)
    .map((l) => ({
      id: String(l.id).trim(),
      title: String(l.title).trim().slice(0, 60),
    }));

  const rawEdges = Array.isArray(result?.edges) ? result.edges : [];
  const edges = rawEdges
    .filter(
      (e) =>
        e &&
        seenIds.has(String(e.from)) &&
        seenIds.has(String(e.to)) &&
        String(e.from) !== String(e.to)
    )
    .map((e) => ({
      from: String(e.from),
      to: String(e.to),
      label: typeof e.label === 'string' && e.label.trim() ? e.label.trim().slice(0, 28) : '',
    }));

  const notes = Array.isArray(result?.notes)
    ? result.notes.filter((t) => typeof t === 'string' && t.trim()).slice(0, 3)
    : [];

  const direction = result?.direction === 'TB' ? 'TB' : 'LR';
  const title = typeof result?.title === 'string' ? result.title.trim().slice(0, 90) : '';

  const plan = layoutDiagram(nodes, edges, objects, viewportCenter, { title, direction, lanes, notes });
  return {
    summary: title
      ? `Created diagram: ${title}`
      : `Created diagram with ${nodes.length} nodes and ${edges.length} connections`,
    plan,
  };
}

// Helper: find which shape center is closest to a connector endpoint (within tolerance)
function findNearestShape(shapes, px, py, maxDist = 110) {
  let best = null;
  let bestDist = maxDist;
  for (const s of shapes) {
    const cx = s.x + (s.width || 0) / 2;
    const cy = s.y + (s.height || 0) / 2;
    const halfW = (s.width || 0) / 2;
    const halfH = (s.height || 0) / 2;
    const dx = Math.max(0, Math.abs(px - cx) - halfW);
    const dy = Math.max(0, Math.abs(py - cy) - halfH);
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = s;
    }
  }
  return best;
}

// 4. System Design Critique (returns actionable comments anchored to real board objectIds)
async function planCritique({ objects, prompt }) {
  const nonEmpty = objects.filter(
    (o) => o && (o.type === 'rect' || o.type === 'ellipse' || o.type === 'sticky' || o.type === 'frame' || o.type === 'text' || o.type === 'connector')
  );
  if (nonEmpty.length === 0) {
    throw new AppError('Add a system design or diagram to the board before running a critique', 400, 'EMPTY_BOARD');
  }

  const shapes = nonEmpty.filter((o) => o.type !== 'connector' && o.type !== 'frame');
  const frames = nonEmpty.filter((o) => o.type === 'frame');
  const connectors = nonEmpty.filter((o) => o.type === 'connector');
  const validIds = new Set(nonEmpty.filter((o) => o.type !== 'connector').map((o) => o.id));

  const nodeLines = shapes.slice(0, 60).map((o) => {
    const label = o.text?.trim() || '(unlabeled)';
    const parentFrame = frames.find(
      (f) => o.x >= f.x && o.y >= f.y && o.x <= f.x + f.width && o.y <= f.y + f.height
    );
    const groupSuffix = parentFrame?.text ? ` [in frame: "${parentFrame.text.trim()}"]` : '';
    return `- id="${o.id}" type=${o.type} text="${label.slice(0, 120)}"${groupSuffix}`;
  });

  const frameLines = frames.slice(0, 20).map(
    (f) => `- id="${f.id}" frame="${(f.text || 'Frame').trim().slice(0, 80)}"`
  );

  const edgeLines = connectors.slice(0, 60).map((c) => {
    const from = findNearestShape(shapes, c.x, c.y);
    const to = findNearestShape(shapes, c.x + (c.width || 0), c.y + (c.height || 0));
    const fromLabel = from ? `"${(from.text || from.type).trim().slice(0, 40)}"` : 'unknown';
    const toLabel = to ? `"${(to.text || to.type).trim().slice(0, 40)}"` : 'unknown';
    return `- arrow: ${fromLabel} -> ${toLabel}`;
  });

  const systemPrompt = [
    'You are a pragmatic Principal Systems Architect reviewing a collaborative system design whiteboard.',
    'Identify the most impactful architectural gaps, risks, or improvements:',
    '- Single points of failure, missing redundancy, or unaddressed failover',
    '- Bottlenecks, missing caching, queues, async decoupling, or rate limiting',
    '- Auth, authorization, encryption, secrets, or data-exposure risks',
    '- Missing observability (metrics, tracing, alerting), retries, dead-letter queues, or backups',
    '- Unclear ownership, boundaries, or ambiguous data flows',
    'Produce 3 to 6 crisp, constructive critique comments.',
    'Attach each comment to the most relevant exact `objectId` copied verbatim from the board list (or `null` if it applies to the overall design).',
    'Respond ONLY with JSON:',
    '{"summary": string, "comments": [{"objectId": string | null, "severity": "high" | "medium" | "low", "category": "reliability" | "scalability" | "security" | "clarity", "title": string, "comment": string}]}',
  ].join('\n');

  const boardDigest = [
    nodeLines.length ? `Nodes:\n${nodeLines.join('\n')}` : '',
    frameLines.length ? `Frames:\n${frameLines.join('\n')}` : '',
    edgeLines.length ? `Connections:\n${edgeLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const userPrompt = `${prompt ? `Focus / review question: ${prompt}\n\n` : ''}System design board contents:\n${boardDigest}`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      summary: { type: 'STRING' },
      comments: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            objectId: { type: 'STRING', nullable: true },
            severity: { type: 'STRING', enum: ['high', 'medium', 'low'] },
            category: { type: 'STRING', enum: ['reliability', 'scalability', 'security', 'clarity'] },
            title: { type: 'STRING' },
            comment: { type: 'STRING' },
          },
          required: ['severity', 'category', 'title', 'comment'],
        },
      },
    },
    required: ['summary', 'comments'],
  };

  const result = await generateJsonWithGemini({
    systemPrompt,
    userPrompt,
    responseSchema,
    maxOutputTokens: 4096,
  });
  const rawComments = Array.isArray(result?.comments) ? result.comments : [];

  const VALID_SEVERITIES = new Set(['high', 'medium', 'low']);
  const VALID_CATEGORIES = new Set(['reliability', 'scalability', 'security', 'clarity']);

  const comments = [];
  for (const item of rawComments.slice(0, 8)) {
    if (!item || typeof item.comment !== 'string' || !item.comment.trim()) continue;
    const rawId = typeof item.objectId === 'string' ? item.objectId.trim() : '';
    const objectId = rawId && validIds.has(rawId) ? rawId : null;
    const severity = VALID_SEVERITIES.has(String(item.severity).toLowerCase())
      ? String(item.severity).toLowerCase()
      : 'medium';
    const category = VALID_CATEGORIES.has(String(item.category).toLowerCase())
      ? String(item.category).toLowerCase()
      : 'reliability';
    const title = typeof item.title === 'string' && item.title.trim()
      ? item.title.trim().slice(0, 90)
      : 'Design note';
    const body = item.comment.trim().slice(0, 1000);

    comments.push({
      objectId,
      severity,
      category,
      title,
      comment: body,
      formattedContent: `[AI Critique · ${severity.toUpperCase()} · ${category}] ${title}\n${body}`,
    });
  }

  if (comments.length === 0) {
    throw new AppError('AI did not return any critique comments for this board', 502, 'AI_INVALID_RESPONSE');
  }

  const summary =
    typeof result?.summary === 'string' && result.summary.trim()
      ? result.summary.trim().slice(0, 200)
      : `Left ${comments.length} design critique comment${comments.length === 1 ? '' : 's'}`;

  return { summary, comments };
}

module.exports = {
  planSummary,
  planClusters,
  planDiagram,
  planCritique,
};
