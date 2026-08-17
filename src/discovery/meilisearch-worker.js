/**
 * Meilisearch Worker — processes meili_upsert / meili_delete jobs (Phase 17.8A)
 */

const { MeilisearchService } = require('./meilisearch-service');
const { createSqliteAdapter } = require('./sqlite-adapter');
const { processMeiliRepair } = require('./meilisearch-repair');
const { clearRepairJobPending } = require('./meilisearch-health');
const { db } = require('../../db');

async function processMeiliUpsert(data = {}, meili = new MeilisearchService()) {
  const row = data.row;
  if (!row || !row.id) return { skipped: true, reason: 'no_row' };

  const available = meili.available || await meili.connect();
  if (!available) return { skipped: true, reason: 'meilisearch_unavailable' };

  await meili.ensureIndex();
  const result = await meili.indexDocuments([row]);
  return { indexed: result.indexed, id: row.id, taskUid: result.taskUid };
}

async function processMeiliDelete(data = {}, meili = new MeilisearchService()) {
  const id = data.id;
  if (!id) return { skipped: true, reason: 'no_id' };

  const available = meili.available || await meili.connect();
  if (!available) return { skipped: true, reason: 'meilisearch_unavailable' };

  const result = await meili.deleteDocuments([id]);
  return { deleted: result.deleted, id, taskUid: result.taskUid };
}

async function processMeiliRepairJob(data = {}, meili = new MeilisearchService()) {
  const adapter = createSqliteAdapter(db);
  try {
    return await processMeiliRepair(data, meili, adapter);
  } finally {
    clearRepairJobPending();
  }
}

module.exports = {
  processMeiliUpsert,
  processMeiliDelete,
  processMeiliRepairJob
};
