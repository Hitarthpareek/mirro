const evalService = require('../services/eval.service');
const { validateCreateObjectInput, validateUpdateObjectInput } = require('../utils/validation.util');

async function createSession(req, res) {
  const session = await evalService.createEvalSession();
  res.status(201).json(session);
}

async function listObjects(req, res) {
  const objects = await evalService.listBoardObjects(req.params.boardId, req.user);
  res.status(200).json({ objects });
}

async function createObject(req, res) {
  const input = validateCreateObjectInput(req.body);
  const result = await evalService.createBoardObject(req.params.boardId, req.user, input);
  res.status(201).json(result);
}

async function updateObject(req, res) {
  const patch = validateUpdateObjectInput(req.body);
  const object = await evalService.updateBoardObject(
    req.params.boardId,
    req.user,
    req.params.id,
    patch
  );
  res.status(200).json(object);
}

module.exports = {
  createSession,
  listObjects,
  createObject,
  updateObject,
};
