const aiService = require('../services/ai.service');
const { validateCreateAiJobInput, validateAppliedPayload } = require('../utils/validation.util');

async function createJob(req, res) {
  const input = validateCreateAiJobInput(req.body);
  const job = await aiService.createJob(req.params.boardId, req.auth.userId, input);

  res.status(202).json({
    success: true,
    data: { job },
  });
}

async function listJobs(req, res) {
  const jobs = await aiService.listJobs(req.params.boardId, req.auth.userId);

  res.status(200).json({
    success: true,
    data: { jobs },
  });
}

async function getJob(req, res) {
  const job = await aiService.getJob(req.params.boardId, req.auth.userId, req.params.jobId);

  res.status(200).json({
    success: true,
    data: { job },
  });
}

async function cancelJob(req, res) {
  const job = await aiService.cancelJob(req.params.boardId, req.auth.userId, req.params.jobId);

  res.status(200).json({
    success: true,
    data: { job },
  });
}

async function markApplied(req, res) {
  const payload = validateAppliedPayload(req.body);
  const job = await aiService.markApplied(
    req.params.boardId,
    req.auth.userId,
    req.params.jobId,
    payload
  );

  res.status(200).json({
    success: true,
    data: { job },
  });
}

async function undoJob(req, res) {
  const job = await aiService.undoJob(req.params.boardId, req.user, req.params.jobId);

  res.status(200).json({
    success: true,
    data: { job },
  });
}

module.exports = {
  createJob,
  listJobs,
  getJob,
  cancelJob,
  markApplied,
  undoJob,
};
