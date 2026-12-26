require('dotenv/config');
const { Worker } = require('bullmq');
const { prisma } = require('../../lib/prisma');
const { cacheDel } = require('../../lib/redis');
const { createNotification } = require('../notifications/services/notifications.service');
const { readBoardObjectsSnapshot } = require('./utils/boardSnapshot.util');
const { planSummary, planClusters, planDiagram, planCritique } = require('./services/planners.service');
const { AI_QUEUE_NAME, createRedisConnection, isQueueConfigured, publishAiJobEvent } = require('./services/queue.service');
const { JOB_SELECT, jobsCacheKey } = require('./services/ai.service');

let activeWorker = null;
let workerConnection = null;

async function updateProgress(jobId, userId, boardId, progress, extra = {}) {
  const updated = await prisma.aiJob.update({
    where: { id: jobId },
    data: { progress, ...extra },
    select: JOB_SELECT,
  });
  await cacheDel(jobsCacheKey(boardId));
  await publishAiJobEvent(userId, { job: updated });
  return updated;
}

async function processAiJob(bullJob) {
  const { jobId } = bullJob.data;
  const dbJob = await prisma.aiJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      boardId: true,
      requestedById: true,
      type: true,
      status: true,
      input: true,
      board: { select: { title: true } },
    },
  });

  if (!dbJob || dbJob.status === 'CANCELLED') {
    return null;
  }

  const input = dbJob.input && typeof dbJob.input === 'object' ? dbJob.input : {};

  try {
    await updateProgress(dbJob.id, dbJob.requestedById, dbJob.boardId, 15, {
      status: 'PROCESSING',
      startedAt: new Date(),
      error: null,
    });

    const objects = await readBoardObjectsSnapshot(dbJob.boardId);

    await updateProgress(dbJob.id, dbJob.requestedById, dbJob.boardId, 45);

    let planned;
    let completionResult;
    let appliedAt = null;

    if (dbJob.type === 'SUMMARIZE') {
      planned = await planSummary({
        objects,
        prompt: input.prompt || '',
        viewportCenter: input.viewportCenter || null,
      });
      completionResult = {
        summary: planned.summary,
        plan: planned.plan,
      };
    } else if (dbJob.type === 'CLUSTER_STICKIES') {
      planned = await planClusters({
        objects,
        prompt: input.prompt || '',
        viewportCenter: input.viewportCenter || null,
      });
      completionResult = {
        summary: planned.summary,
        plan: planned.plan,
      };
    } else if (dbJob.type === 'GENERATE_DIAGRAM') {
      planned = await planDiagram({
        objects,
        prompt: input.prompt || '',
        viewportCenter: input.viewportCenter || null,
      });
      completionResult = {
        summary: planned.summary,
        plan: planned.plan,
      };
    } else if (dbJob.type === 'CRITIQUE') {
      planned = await planCritique({
        objects,
        prompt: input.prompt || '',
      });

      const createdIds = [];
      for (const item of planned.comments) {
        const created = await prisma.comment.create({
          data: {
            boardId: dbJob.boardId,
            objectId: item.objectId,
            authorId: dbJob.requestedById,
            content: item.formattedContent,
          },
          select: { id: true },
        });
        createdIds.push(created.id);
      }

      appliedAt = new Date();
      completionResult = {
        summary: planned.summary,
        commentsCreated: createdIds.length,
        commentIds: createdIds,
        critiques: planned.comments.map((c) => ({
          objectId: c.objectId,
          severity: c.severity,
          category: c.category,
          title: c.title,
        })),
      };
    } else {
      throw new Error(`Unsupported AI job type: ${dbJob.type}`);
    }

    await updateProgress(dbJob.id, dbJob.requestedById, dbJob.boardId, 85);

    const completedJob = await updateProgress(dbJob.id, dbJob.requestedById, dbJob.boardId, 100, {
      status: 'COMPLETED',
      result: completionResult,
      completedAt: new Date(),
      ...(appliedAt ? { appliedAt } : {}),
    });

    await createNotification({
      userId: dbJob.requestedById,
      type: 'AI_JOB_COMPLETED',
      boardId: dbJob.boardId,
      payload: {
        jobId: dbJob.id,
        jobType: dbJob.type,
        boardTitle: dbJob.board?.title || 'board',
        preview: planned.summary,
      },
    }).catch(() => {});

    return completedJob.id;
  } catch (err) {
    await updateProgress(dbJob.id, dbJob.requestedById, dbJob.boardId, 100, {
      status: 'FAILED',
      error: err.message || 'AI job failed',
      completedAt: new Date(),
    }).catch(() => {});

    await createNotification({
      userId: dbJob.requestedById,
      type: 'AI_JOB_FAILED',
      boardId: dbJob.boardId,
      payload: {
        jobId: dbJob.id,
        jobType: dbJob.type,
        boardTitle: dbJob.board?.title || 'board',
        preview: err.message || 'AI job failed',
      },
    }).catch(() => {});

    throw err;
  }
}

function startAiWorker() {
  if (activeWorker || !isQueueConfigured()) return null;

  workerConnection = createRedisConnection('worker');
  // Higher stalledInterval / drainDelay reduces idle command usage on Upstash Redis
  activeWorker = new Worker(AI_QUEUE_NAME, processAiJob, {
    connection: workerConnection,
    concurrency: 2,
    stalledInterval: 300000,
    drainDelay: 30,
  });

  activeWorker.on('failed', (job, err) => {
    console.error(`[AI Worker] Job ${job?.id} failed:`, err?.message);
  });

  activeWorker.on('error', (err) => {
    console.error('[AI Worker] Error:', err?.message);
  });

  console.log('BullMQ AI worker started');
  return activeWorker;
}

async function stopAiWorker() {
  if (!activeWorker) return;
  const worker = activeWorker;
  const conn = workerConnection;
  activeWorker = null;
  workerConnection = null;
  await worker.close().catch(() => {});
  await conn?.quit().catch(() => {});
}

// Allow running standalone via `npm run worker`
if (require.main === module) {
  if (!isQueueConfigured()) {
    console.error('REDIS_URL is required to start the AI worker');
    process.exit(1);
  }
  startAiWorker();
  const stop = async () => {
    await stopAiWorker();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = {
  startAiWorker,
  stopAiWorker,
  processAiJob,
};
