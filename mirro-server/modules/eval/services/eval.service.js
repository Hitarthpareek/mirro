const crypto = require('node:crypto');
const Y = require('yjs');
const { prisma } = require('../../../lib/prisma');
const { AppError } = require('../../../shared/utils/appError');
const { hashPassword } = require('../../auth/utils/password.util');
const { generateRefreshToken, signAccessToken } = require('../../auth/utils/token.util');
const { getBoardAccess } = require('../../boards/utils/boardAccess.util');
const { getRealtimeServer } = require('../../realtime/services/hocuspocus.service');
const { serializeObject } = require('../utils/validation.util');

const ROLE_WRITE_ALLOWED = ['OWNER', 'EDITOR'];

function requireRealtimeServer() {
  const server = getRealtimeServer();
  if (!server) {
    throw new AppError('Realtime server is not running', 503, 'REALTIME_UNAVAILABLE');
  }
  return server;
}

async function withBoardDocument(boardId, context, handler) {
  const server = requireRealtimeServer();
  const documentName = `board:${boardId}`;
  const connection = await server.hocuspocus.openDirectConnection(documentName, {
    ...context,
    source: 'direct',
    origin: 'rest',
  });

  try {
    let result;
    await connection.transact((document) => {
      result = handler(document);
    });
    return result;
  } finally {
    // Keep document warm in memory to coalesce concurrent eval requests cleanly
    await connection.disconnect({ unloadImmediately: false });
  }
}

async function createEvalSession() {
  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const passwordHash = await hashPassword(`EvalPass!${suffix}`);

  const specs = [
    { key: 'owner', name: 'Eval Owner', email: `eval-owner-${suffix}@mirro.local` },
    { key: 'editor', name: 'Eval Editor', email: `eval-editor-${suffix}@mirro.local` },
    { key: 'commenter', name: 'Eval Commenter', email: `eval-commenter-${suffix}@mirro.local` },
    { key: 'viewer', name: 'Eval Viewer', email: `eval-viewer-${suffix}@mirro.local` },
  ];

  const created = await prisma.$transaction(async (tx) => {
    const users = {};
    const tokens = {};

    for (const spec of specs) {
      const user = await tx.user.create({
        data: { name: spec.name, email: spec.email, passwordHash },
        select: { id: true, email: true },
      });

      const { tokenHash, expiresAt } = generateRefreshToken();
      const session = await tx.session.create({
        data: { userId: user.id, tokenHash, expiresAt },
        select: { id: true },
      });

      users[spec.key] = user;
      tokens[spec.key] = signAccessToken({
        userId: user.id,
        email: user.email,
        sessionId: session.id,
      });
    }

    const board = await tx.board.create({
      data: {
        ownerId: users.owner.id,
        title: `Eval Board ${suffix}`,
        description: 'Automated test session board',
      },
      select: { id: true },
    });

    await tx.boardMember.createMany({
      data: [
        { boardId: board.id, userId: users.editor.id, role: 'EDITOR', grantedBy: users.owner.id },
        { boardId: board.id, userId: users.commenter.id, role: 'COMMENTER', grantedBy: users.owner.id },
        { boardId: board.id, userId: users.viewer.id, role: 'VIEWER', grantedBy: users.owner.id },
      ],
    });

    return {
      board_id: board.id,
      owner_token: tokens.owner,
      editor_token: tokens.editor,
      commenter_token: tokens.commenter,
      viewer_token: tokens.viewer,
    };
  });

  return created;
}

async function listBoardObjects(boardId, user) {
  const { board, role } = await getBoardAccess(boardId, user.id);

  const objects = await withBoardDocument(board.id, { user, boardId: board.id, role }, (document) => {
    const yObjects = document.getMap('objects');
    const items = [];

    yObjects.forEach((value, id) => {
      if (value instanceof Y.Map) {
        items.push(serializeObject(id, value));
      }
    });

    return items;
  });

  return objects;
}

async function createBoardObject(boardId, user, input) {
  const { board, role } = await getBoardAccess(boardId, user.id, ROLE_WRITE_ALLOWED);
  const id = crypto.randomUUID();

  await withBoardDocument(board.id, { user, boardId: board.id, role }, (document) => {
    const yObjects = document.getMap('objects');
    const yObj = new Y.Map();

    yObj.set('id', id);
    yObj.set('type', input.type);
    yObj.set('x', input.x);
    yObj.set('y', input.y);
    yObj.set('width', input.width);
    yObj.set('height', input.height);
    yObj.set('text', input.text);
    yObj.set('fill', input.fill);
    yObj.set('stroke', input.stroke);
    yObj.set('fontSize', input.fontSize);
    yObj.set('createdBy', user.id);
    yObj.set('updatedAt', Date.now());

    for (const [key, value] of Object.entries(input.extra || {})) {
      if (!['id', 'fill', 'stroke', 'fontSize', 'createdBy', 'updatedAt'].includes(key)) {
        yObj.set(key, value);
      }
    }

    yObjects.set(id, yObj);
  });

  return { id };
}

async function updateBoardObject(boardId, user, objectId, patch) {
  const { board, role } = await getBoardAccess(boardId, user.id, ROLE_WRITE_ALLOWED);

  const updated = await withBoardDocument(board.id, { user, boardId: board.id, role }, (document) => {
    const yObjects = document.getMap('objects');
    const yObj = yObjects.get(objectId);

    if (!(yObj instanceof Y.Map)) {
      throw new AppError('Object not found on this board', 404, 'OBJECT_NOT_FOUND');
    }

    for (const [key, value] of Object.entries(patch)) {
      yObj.set(key, value);
    }
    yObj.set('updatedAt', Date.now());

    return serializeObject(objectId, yObj);
  });

  return updated;
}

module.exports = {
  createEvalSession,
  listBoardObjects,
  createBoardObject,
  updateBoardObject,
};
