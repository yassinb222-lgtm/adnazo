/**
 * Meilisearch Queue — incremental index updates via BullMQ (Phase 17.8A)
 * Jobs: meili_upsert, meili_delete (discovery-imports queue)
 */

const { getQueue } = require('./import-queue');

const MEILI_JOBS = ['meili_upsert', 'meili_delete', 'meili_repair'];

const jobDefaults = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1500 },
  removeOnComplete: { age: 86400, count: 2000 },
  removeOnFail: { age: 7 * 86400 }
};

async function enqueueMeiliUpsert(row, options = {}) {
  if (!row || !row.id) return null;
  if (options.immediate) {
    const { processMeiliUpsert } = require('./meilisearch-worker');
    return processMeiliUpsert({ row });
  }
  return getQueue().add('meili_upsert', { row }, { ...jobDefaults, ...options });
}

async function enqueueMeiliDelete(id, options = {}) {
  if (!id) return null;
  if (options.immediate) {
    const { processMeiliDelete } = require('./meilisearch-worker');
    return processMeiliDelete({ id });
  }
  return getQueue().add('meili_delete', { id }, { ...jobDefaults, ...options });
}

async function enqueueMeiliRepair(data = {}, options = {}) {
  if (options.immediate) {
    const { processMeiliRepair } = require('./meilisearch-repair');
    const { clearRepairJobPending } = require('./meilisearch-health');
    try {
      return processMeiliRepair(data, undefined, options.adapter);
    } finally {
      clearRepairJobPending();
    }
  }
  return getQueue().add('meili_repair', data, { ...jobDefaults, ...options });
}

module.exports = {
  MEILI_JOBS,
  enqueueMeiliUpsert,
  enqueueMeiliDelete,
  enqueueMeiliRepair
};
