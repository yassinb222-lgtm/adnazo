/**
 * Discovery Scheduler — Adnazo Discovery Connectors (Phase 17.4)
 *
 * Registers repeatable BullMQ jobs so ingestion and maintenance run on a
 * schedule without manual intervention. Uses BullMQ repeatable jobs when
 * Redis is available; otherwise falls back to in-process timers against the
 * in-memory queue (dev/test) so behavior is always testable.
 *
 * Schedules:
 *   meta_sync   — hourly (Meta Ad Library)
 *   reindex     — every 6 hours   (re-materialize ad_index)
 *   cleanup     — daily           (freshness lifecycle + prune)
 */
const importQueue = require('./import-queue');

const REPEAT_SCHEDULES = {
  meta_sync: { every: 60 * 60 * 1000 },          // 1 hour
  google_sync: { every: 2 * 60 * 60 * 1000 },   // 2 hours
  reindex: { every: 6 * 60 * 60 * 1000 },        // 6 hours
  cleanup: { every: 24 * 60 * 60 * 1000 }        // 1 day
};

const JOB_NAMES = Object.keys(REPEAT_SCHEDULES);

let timers = [];

function hasRepeatableSupport() {
  const q = importQueue.getQueue();
  // BullMQ Queue instances expose `upsertJobScheduler`/`add` with repeat opts.
  return typeof q.upsertJobScheduler === 'function' || typeof q.add === 'function';
}

async function setupScheduledJobs(options = {}) {
  const enabled = options.enabled !== false;
  const schedules = { ...REPEAT_SCHEDULES, ...(options.schedules || {}) };
  const q = importQueue.getQueue();

  for (const name of JOB_NAMES) {
    const cfg = schedules[name];
    if (!cfg) continue;
    try {
      if (!enabled) continue;
      // BullMQ repeatable job: pattern `every` in ms requires `repeat` option.
      await q.add(name, {}, {
        repeat: { every: cfg.every },
        jobId: name,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { age: 86400, count: 100 },
        removeOnFail: { age: 7 * 86400 }
      });
    } catch (e) {
      // BullMQ requires repeating tasks to be added with `repeat`; if the
      // queue is the in-memory fallback, fall through to a setInterval.
      const ms = cfg.every || 3600000;
      const timer = setInterval(() => {
        try {
          importQueue.enqueue(name, {}).catch(() => {});
        } catch (_) { /* swallow */ }
      }, ms);
      timer.unref && timer.unref();
      timers.push(timer);
    }
  }
}

function stop() {
  timers.forEach((t) => clearInterval(t));
  timers = [];
}

module.exports = { setupScheduledJobs, stop, REPEAT_SCHEDULES, JOB_NAMES };