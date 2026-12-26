require('dotenv/config');
const { Redis } = require('@upstash/redis');

/**
 * Upstash Redis REST client (used for caching and rate limiting).
 * Uses UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from .env.
 */
const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? Redis.fromEnv()
    : null;

function isRedisConfigured() {
  return redis !== null;
}

async function cacheGet(key) {
  if (!redis) return null;
  try {
    return await redis.get(key);
  } catch (err) {
    console.error(`[Redis] cacheGet failed for ${key}:`, err.message);
    return null;
  }
}

async function cacheSet(key, value, ttlSeconds = 60) {
  if (!redis) return false;
  try {
    await redis.set(key, value, { ex: ttlSeconds });
    return true;
  } catch (err) {
    console.error(`[Redis] cacheSet failed for ${key}:`, err.message);
    return false;
  }
}

async function cacheDel(...keys) {
  if (!redis || keys.length === 0) return;
  try {
    await redis.del(...keys);
  } catch (err) {
    console.error('[Redis] cacheDel failed:', err.message);
  }
}

module.exports = {
  redis,
  isRedisConfigured,
  cacheGet,
  cacheSet,
  cacheDel,
};
