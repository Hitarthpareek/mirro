const versionsService = require('../services/versions.service');
const { validateCreateVersionInput } = require('../utils/validation.util');

async function listVersions(req, res) {
  const versions = await versionsService.listVersions(req.params.boardId, req.auth.userId);

  res.status(200).json({
    success: true,
    data: { versions },
  });
}

async function saveVersion(req, res) {
  const input = validateCreateVersionInput(req.body);
  const version = await versionsService.saveVersion(req.params.boardId, req.auth.userId, input);

  res.status(201).json({
    success: true,
    data: { version },
  });
}

async function restoreVersion(req, res) {
  const data = await versionsService.restoreVersion(
    req.params.boardId,
    req.user,
    req.params.versionId
  );

  res.status(200).json({
    success: true,
    data,
  });
}

module.exports = {
  listVersions,
  saveVersion,
  restoreVersion,
};
