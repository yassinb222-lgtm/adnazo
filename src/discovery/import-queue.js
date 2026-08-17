/**
 * Discovery Import Queue — Adnazo Discovery Connectors (Phase 17.2)
 *
 * BullMQ-backed job queue for connector sync operations.
 * Falls back to in-memory adapter when Redis is disabled/unavailable.
 */

let Queue = null;
try {
  ({ Queue } = require('bullmq'));
} catch (e) {
  Queue = null;
}

const JOB_NAMES = ['meta_sync', 'google_sync', 'reindex', 'cleanup'];
const QUEUE_STATS_TIMEOUT_MS = parseInt(process.env.DISCOVERY_QUEUE_STATS_TIMEOUT_MS || '5000', 10);

function useInMemoryQueue() {
  return process.env.REDIS_DISABLED === 'true'
    || process.env.DISCOVERY_QUEUE_DISABLED === 'true'
    || !Queue;
}

function createInMemoryQueue() {
  return {
    _inMemory: true,
    _jobs: [],
    async add(name, data, options = {}) {
      this._jobs.push({ name, data, options });
      return { id: this._jobs.length, name, data };
    },
    async getJobCounts() {
      return {
        waiting: this._jobs.length,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0
      };
    },
    async close() {}
  };
}

function getConnection() {
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    connectTimeout: parseInt(process.env.REDIS_CONNECT_TIMEOUT_MS || '5000', 10),
    maxRetriesPerRequest: null,
    enableOfflineQueue: false,
    lazyConnect: true
  };
}

let queue = null;

function getQueue() {
  if (queue) return queue;
  if (useInMemoryQueue()) {
    queue = createInMemoryQueue();
    return queue;
  }
  queue = new Queue('discovery-imports', { connection: getConnection() });
  return queue;
}

async function enqueue(jobName, data = {}, options = {}) {
  if (!JOB_NAMES.includes(jobName)) {
    throw new Error(`Unknown discovery import job: ${jobName}`);
  }
  return getQueue().add(jobName, data, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { age: 86400, count: 1000 },
    removeOnFail: { age: 7 * 86400 },
    ...options
  });
}

async function enqueueSync(sourceKey) {
  const map = { meta: 'meta_sync', google: 'google_sync' };
  const jobName = map[sourceKey];
  if (!jobName) throw new Error(`No sync job for source: ${sourceKey}`);
  return enqueue(jobName, { source_key: sourceKey });
}

async function getStats() {
  const q = getQueue();
  if (q._inMemory) {
    return q.getJobCounts();
  }
  return Promise.race([
    q.getJobCounts(),
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Redis queue stats timeout')), QUEUE_STATS_TIMEOUT_MS);
    })
  ]).catch(() => ({
    waiting: 0,
    active: 0,
    completed: 0,
    failed: 0,
    delayed: 0,
    unavailable: true
  }));
}

async function close() {
  if (queue && typeof queue.close === 'function') {
    try {
      await queue.close();
    } catch (_) {
      // ignore shutdown errors
    }
    queue = null;
  }
}

module.exports = {
  JOB_NAMES,
  enqueue,
  enqueueSync,
  getStats,
  getQueue,
  close,
  useInMemoryQueue
};
