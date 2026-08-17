/**
 * Meilisearch Sync — SQLite ad_index → Meilisearch (Phase 17.8 / 17.8A)
 * Full sync only when index is empty (startup). Incremental via queue otherwise.
 */

const { MeilisearchService, BATCH_SIZE } = require('./meilisearch-service');
const { autoRecoverIfNeeded } = require('./meilisearch-health');

async function syncAdIndexFromSqlite(adapter, meili = new MeilisearchService(), batchSize = BATCH_SIZE) {
  if (!adapter) return { synced: 0, skipped: true, reason: 'no_adapter' };

  const available = meili.available || await meili.connect();
  if (!available) return { synced: 0, skipped: true, reason: 'meilisearch_unavailable' };

  await meili.ensureIndex();

  let offset = 0;
  let synced = 0;
  while (true) {
    const rows = adapter.all(
      'SELECT * FROM ad_index WHERE status = ? ORDER BY id ASC LIMIT ? OFFSET ?',
      ['active', batchSize, offset]
    );
    if (!rows || !rows.length) break;
    await meili.indexDocuments(rows);
    synced += rows.length;
    offset += batchSize;
    if (rows.length < batchSize) break;
  }

  return { synced, skipped: false };
}

/**
 * Startup consistency check: full sync only when Meilisearch index is empty
 * but SQLite has active documents.
 */
async function ensureStartupSync(adapter, meili = new MeilisearchService()) {
  if (!adapter) return { skipped: true, reason: 'no_adapter' };

  const available = meili.available || await meili.connect();
  if (!available) return { skipped: true, reason: 'meilisearch_unavailable' };

  await meili.ensureIndex();

  const stats = await meili.getIndexStats();
  const sqliteRow = adapter.get("SELECT COUNT(*) AS count FROM ad_index WHERE status = 'active'");
  const sqliteCount = sqliteRow ? sqliteRow.count : 0;

  if (stats.numberOfDocuments === 0 && sqliteCount > 0) {
    const result = await syncAdIndexFromSqlite(adapter, meili);
    return { ...result, initial: true };
  }

  autoRecoverIfNeeded(adapter, meili).catch(() => {});

  return {
    skipped: true,
    reason: 'index_populated',
    meiliDocs: stats.numberOfDocuments,
    sqliteCount
  };
}

module.exports = {
  syncAdIndexFromSqlite,
  ensureStartupSync,
  BATCH_SIZE
};
