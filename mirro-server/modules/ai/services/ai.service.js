const { prisma } = require('../../../lib/prisma');
const { cacheGet, cacheSet, cacheDel } = require('../../../lib/redis');
const { AppError } = require('../../../shared/utils/appError');
const { getBoardAccess } = require('../../boards/utils/boardAccess.util');
const { applyUndoOnLiveBoard } = require('../utils/boardSnapshot.util');
const { validateJobId } = require('../utils/validation.util');
const { enqueueAiJob, removeQueuedJob, publishAiJobEvent } = require('./queue.service');

const AI_WRITE_ROLES = ['OWNER', 'EDITOR'];
const JOBS_CACHE_TTL_SEC = 15;

function jobsCacheKey(boardId) {
  return `ai:jobs:${boardId}`;
}

const JOB_SELECT = {
  id: true,
  boardId: true,
  requestedById: true,
  type: true,
  status: true,
  progress: true,
  input: true,
  result: true,
  error: true,
  startedAt: true,
  completedAt: true,
  appliedAt: true,
  undoneAt: true,
  createdAt: true,
  updatedAt: true,
  requester: {
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
    },
  },
};

async function createJob(boardId, userId, { type, prompt, viewportCenter }) {
  await getBoardAccess(boardId, userId, AI_WRITE_ROLES);

  const job = await prisma.aiJob.create({
    data: {
      boardId,
      requestedById: userId,
      type,
      status: 'QUEUED',
      progress: 0,
      input: {
        prompt: prompt || '',
        viewportCenter: viewportCenter || null,
      },
    },
    select: JOB_SELECT,
  });

  await cacheDel(jobsCacheKey(boardId));

  try {
    await enqueueAiJob(job.id, { boardId, userId, type });
  } catch (err) {
    await prisma.aiJob.update({
      where: { id: job.id },
      data: {
        status: 'FAILED',
        error: err.message,
        completedAt: new Date(),
      },
    });
    await cacheDel(jobsCacheKey(boardId));
    throw err;
  }

  await publishAiJobEvent(userId, { job });
  return job;
}

async function listJobs(boardId, userId) {
  await getBoardAccess(boardId, userId);

  const key = jobsCacheKey(boardId);
  const cached = await cacheGet(key);
  if (Array.isArray(cached)) {
    return cached;
  }

  const jobs = await prisma.aiJob.findMany({
    where: { boardId },
    select: JOB_SELECT,
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  await cacheSet(key, jobs, JOBS_CACHE_TTL_SEC);
  return jobs;
}

async function getJob(boardId, userId, jobId) {
  await getBoardAccess(boardId, userId);
  validateJobId(jobId);

  const job = await prisma.aiJob.findFirst({
    where: { id: jobId, boardId },
    select: JOB_SELECT,
  });

  if (!job) {
    throw new AppError('AI job not found', 404, 'AI_JOB_NOT_FOUND');
  }
  return job;
}

async function cancelJob(boardId, userId, jobId) {
  await getBoardAccess(boardId, userId, AI_WRITE_ROLES);
  validateJobId(jobId);

  const existing = await prisma.aiJob.findFirst({
    where: { id: jobId, boardId },
    select: { id: true, status: true, requestedById: true },
  });

  if (!existing) {
    throw new AppError('AI job not found', 404, 'AI_JOB_NOT_FOUND');
  }
  if (existing.status !== 'QUEUED') {
    throw new AppError('Only queued jobs can be cancelled', 409, 'INVALID_JOB_STATE');
  }

  await removeQueuedJob(existing.id);

  const updated = await prisma.aiJob.update({
    where: { id: existing.id },
    data: {
      status: 'CANCELLED',
      completedAt: new Date(),
    },
    select: JOB_SELECT,
  });

  await cacheDel(jobsCacheKey(boardId));
  await publishAiJobEvent(existing.requestedById, { job: updated });
  return updated;
}

async function markApplied(boardId, userId, jobId, { createdObjectIds, previousStates }) {
  await getBoardAccess(boardId, userId, AI_WRITE_ROLES);
  validateJobId(jobId);

  const existing = await prisma.aiJob.findFirst({
    where: { id: jobId, boardId },
    select: { id: true, status: true, result: true, appliedAt: true },
  });

  if (!existing) {
    throw new AppError('AI job not found', 404, 'AI_JOB_NOT_FOUND');
  }
  if (existing.status !== 'COMPLETED') {
    throw new AppError('Only completed jobs can be marked as applied', 409, 'INVALID_JOB_STATE');
  }

  const nextResult = {
    ...(existing.result && typeof existing.result === 'object' ? existing.result : {}),
    createdObjectIds,
    previousStates,
  };

  const updated = await prisma.aiJob.update({
    where: { id: existing.id },
    data: {
      result: nextResult,
      appliedAt: existing.appliedAt || new Date(),
    },
    select: JOB_SELECT,
  });

  await cacheDel(jobsCacheKey(boardId));
  return updated;
}

/**
 * Server-side fallback to undo an applied AI job (e.g. after page reload
 * when the client's local Y.UndoManager stack is gone).
 */
async function undoJob(boardId, user, jobId) {
  const { role } = await getBoardAccess(boardId, user.id, AI_WRITE_ROLES);
  validateJobId(jobId);

  const existing = await prisma.aiJob.findFirst({
    where: { id: jobId, boardId },
    select: { id: true, type: true, status: true, result: true, appliedAt: true, undoneAt: true },
  });

  if (!existing) {
    throw new AppError('AI job not found', 404, 'AI_JOB_NOT_FOUND');
  }
  if (!existing.appliedAt) {
    throw new AppError('This AI job has not been applied yet', 409, 'JOB_NOT_APPLIED');
  }
  if (existing.undoneAt) {
    throw new AppError('This AI job has already been undone', 409, 'JOB_ALREADY_UNDONE');
  }

  const result = existing.result && typeof existing.result === 'object' ? existing.result : {};
  if (existing.type === 'CRITIQUE' && Array.isArray(result.commentIds) && result.commentIds.length > 0) {
    await prisma.comment.updateMany({
      where: {
        id: { in: result.commentIds },
        boardId,
      },
      data: { deletedAt: new Date() },
    });
  } else {
    await applyUndoOnLiveBoard(boardId, user, role, {
      createdObjectIds: Array.isArray(result.createdObjectIds) ? result.createdObjectIds : [],
      previousStates: result.previousStates && typeof result.previousStates === 'object' ? result.previousStates : {},
    });
  }

  const updated = await prisma.aiJob.update({
    where: { id: existing.id },
    data: { undoneAt: new Date() },
    select: JOB_SELECT,
  });

  await cacheDel(jobsCacheKey(boardId));
  await publishAiJobEvent(user.id, { job: updated });
  return updated;
}

module.exports = {
  JOB_SELECT,
  jobsCacheKey,
  createJob,
  listJobs,
  getJob,
  cancelJob,
  markApplied,
  undoJob,
};
