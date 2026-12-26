const { AppError } = require('../../../shared/utils/appError');
const { loadActiveSession } = require('../../auth/middleware/auth.middleware');
const { isValidUuid } = require('../../auth/utils/validation.util');
const { getBoardAccess } = require('../../boards/utils/boardAccess.util');

const DOCUMENT_PREFIX = 'board:';
const READ_WRITE_ROLES = ['OWNER', 'EDITOR'];

function parseBoardIdFromDocumentName(documentName) {
  if (typeof documentName !== 'string' || !documentName.startsWith(DOCUMENT_PREFIX)) {
    throw new AppError('Invalid realtime document name', 400, 'INVALID_DOCUMENT');
  }
  const boardId = documentName.slice(DOCUMENT_PREFIX.length);
  if (!isValidUuid(boardId)) {
    throw new AppError('Invalid board ID in document name', 400, 'INVALID_ID');
  }
  return boardId;
}

function canWriteRole(role) {
  return READ_WRITE_ROLES.includes(role);
}

async function verifyRealtimeAccess(token, documentName) {
  if (!token || typeof token !== 'string') {
    throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
  }

  const session = await loadActiveSession(token);
  const boardId = parseBoardIdFromDocumentName(documentName);
  const { board, role } = await getBoardAccess(boardId, session.userId);

  return {
    user: session.user,
    boardId: board.id,
    role,
    readOnly: !canWriteRole(role),
  };
}

module.exports = {
  DOCUMENT_PREFIX,
  READ_WRITE_ROLES,
  parseBoardIdFromDocumentName,
  canWriteRole,
  verifyRealtimeAccess,
};
