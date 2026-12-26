const { Queue } = require('bullmq');
const IORedis = require('ioredis');
const { AppError } = require('../../../shared/utils/appError');
const { emitToUser } = require('../../notifications/services/sse.service');

const AI_QUEUE_NAME = 'ai-jobs';
const AI_EVENTS_CHANNEL = 'ai-job-events';

let queueInstance = null;
let queueConnection = null;
let pubConnection = null;
let subConnection = null;
let bridgeReady = false;

function getRedisUrl() {
  return process.env.REDIS_URL || '';
}

function isQueueConfigured() {
  return Boolean(getRedisUrl());
}

function createRedisConnection(label) {
  const url = getRedisUrl();
  if (!url) {
    throw new AppError(
      'REDIS_URL is not configured in mirro-server/.env (TCP rediss:// URL required for BullMQ)',
      500,
      'REDIS_NOT_CONFIGURED'
    );
  }

  const client = new IORedis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy: (times) => Math.min(times * 500, 10000),
  });

  client.on('error', (err) => {
    console.error(`[Redis:${label}]`, err.message);
  });

  return client;
}

function getAiQueue() {
  if (!queueInstance) {
    queueConnection = createRedisConnection('queue');
    queueInstance = new Queue(AI_QUEUE_NAME, {
      connection: queueConnection,
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    });
  }
  return queueInstance;
}

function getPublisher() {
  if (!pubConnection) {
    pubConnection = createRedisConnection('pub');
  }
  return pubConnection;
}

async function publishAiJobEvent(userId, payload) {
  // Always emit directly if running in the same process as Express SSE
  if (userId) {
    emitToUser(userId, 'ai_job', payload);
  }

  if (!isQueueConfigured()) return;
  try {
    await getPublisher().publish(AI_EVENTS_CHANNEL, JSON.stringify({ userId, payload }));
  } catch (err) {
    console.error('[AI:PubSub] Failed to publish event:', err.message);
  }
}

async function startAiEventBridge() {
  if (bridgeReady || !isQueueConfigured()) return;
  bridgeReady = true;

  subConnection = createRedisConnection('sub');
  await subConnection.subscribe(AI_EVENTS_CHANNEL);

  subConnection.on('message', (channel, raw) => {
    if (channel !== AI_EVENTS_CHANNEL) return;
    try {
      const { userId, payload } = JSON.parse(raw);
      if (userId && payload) {
        emitToUser(userId, 'ai_job', payload);
      }
    } catch {
      // Ignore malformed pub/sub message
    }
  });
}

async function enqueueAiJob(jobId, data) {
  const queue = getAiQueue();
  await queue.add('run-ai-job', { jobId, ...data }, { jobId });
}

async function removeQueuedJob(jobId) {
  if (!isQueueConfigured()) return;
  try {
    const queue = getAiQueue();
    const bullJob = await queue.getJob(jobId);
    if (bullJob) {
      await bullJob.remove();
    }
  } catch {
    // Ignore if already picked up or completed
  }
}

async function closeAiQueue() {
  bridgeReady = false;
  await Promise.allSettled([
    queueInstance?.close(),
    subConnection?.quit(),
    pubConnection?.quit(),
    queueConnection?.quit(),
  ]);
  queueInstance = null;
  subConnection = null;
  pubConnection = null;
  queueConnection = null;
}

module.exports = {
  AI_QUEUE_NAME,
  AI_EVENTS_CHANNEL,
  isQueueConfigured,
  createRedisConnection,
  getAiQueue,
  publishAiJobEvent,
  startAiEventBridge,
  enqueueAiJob,
  removeQueuedJob,
  closeAiQueue,
};
