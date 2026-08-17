/**
 * Meilisearch Repair — reindex missing/stale docs only (Phase 17.8B)
 */

const { MeilisearchService, BATCH_SIZE } = require('./meilisearch-service');
const { findMissingDocIds, findStaleDocIds } = require('./meilisearch-consistency');

let repairInProgress = false;

function isRepairInProgress() {
  return repairInProgress;
}

async function repairDocuments(adapter, meili, ids) {
  if (!adapter || !ids || !ids.length) return { repaired: 0, ids: [] };

  let repaired = 0;
  const uniqueIds = [...new Set(ids.map((id) => Number(id)).filter(Boolean))];

  for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
    const batchIds = uniqueIds.slice(i, i + BATCH_SIZE);
    const rows = batchIds
      .map((id) => adapter.get('SELECT * FROM ad_index WHERE id = ?', [id]))
      .filter((row) => row && row.status === 'active');
    if (!rows.length) continue;
    await meili.indexDocuments(rows);
    repaired += rows.length;
  }

  return { repaired, ids: uniqueIds };
}

async function processMeiliRepair(data = {}, meili = new MeilisearchService(), adapter = null) {
  if (!adapter) {
    return { skipped: true, reason: 'no_adapter', repaired: 0 };
  }

  repairInProgress = true;
  try {
    const available = meili.available || await meili.connect();
    if (!available) return { skipped: true, reason: 'meilisearch_unavailable', repaired: 0 };

    await meili.ensureIndex();

    let ids = Array.isArray(data.ids) ? data.ids : [];
    if (!ids.length) {
      const missing = await findMissingDocIds(adapter, meili);
      const stale = await findStaleDocIds(adapter, meili);
      ids = [...new Set([...missing, ...stale])];
    }

    if (!ids.length) return { repaired: 0, ids: [], reason: 'nothing_to_repair' };

    const result = await repairDocuments(adapter, meili, ids);
    return { ...result, reason: data.reason || 'repair' };
  } finally {
    repairInProgress = false;
  }
}

module.exports = {
  isRepairInProgress,
  repairDocuments,
  processMeiliRepair
};
