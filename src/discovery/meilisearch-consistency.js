/**
 * Meilisearch Consistency Checker — sample SQLite vs Meilisearch (Phase 17.8B)
 */

const { MeilisearchService, toMeiliDocument, BATCH_SIZE } = require('./meilisearch-service');

function normalizeTs(value) {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

function compareRecord(sqliteRow, meiliDoc) {
  if (!meiliDoc) return { ok: false, reason: 'missing' };
  const expected = toMeiliDocument(sqliteRow);
  if (normalizeTs(meiliDoc.updated_at) !== normalizeTs(expected.updated_at)) {
    return { ok: false, reason: 'updated_at' };
  }
  if (Number(meiliDoc.recovery_score) !== Number(expected.recovery_score)) {
    return { ok: false, reason: 'recovery_score' };
  }
  if (Number(meiliDoc.id) !== Number(sqliteRow.id)) {
    return { ok: false, reason: 'id' };
  }
  return { ok: true };
}

async function checkConsistency(adapter, meili = new MeilisearchService(), sampleSize = 20) {
  if (!adapter) return { ok: true, checked: 0, mismatches: [], skipped: true };

  const available = meili.available || await meili.connect();
  if (!available) return { ok: false, checked: 0, mismatches: [], reason: 'meilisearch_unavailable' };

  const size = Math.max(1, Math.min(parseInt(sampleSize, 10) || 20, 100));
  const sample = adapter.all(
    "SELECT * FROM ad_index WHERE status = 'active' ORDER BY RANDOM() LIMIT ?",
    [size]
  );
  if (!sample.length) return { ok: true, checked: 0, mismatches: [] };

  const ids = sample.map((r) => r.id);
  const meiliDocs = await meili.getDocuments(ids, ['id', 'updated_at', 'recovery_score']);
  const meiliMap = new Map(meiliDocs.map((d) => [Number(d.id), d]));

  const mismatches = [];
  for (const row of sample) {
    const result = compareRecord(row, meiliMap.get(Number(row.id)));
    if (!result.ok) mismatches.push({ id: row.id, reason: result.reason });
  }

  return {
    ok: mismatches.length === 0,
    checked: sample.length,
    mismatches
  };
}

async function findMissingDocIds(adapter, meili = new MeilisearchService(), batchSize = BATCH_SIZE) {
  if (!adapter) return [];
  const available = meili.available || await meili.connect();
  if (!available) return [];

  const missing = [];
  let offset = 0;
  while (true) {
    const rows = adapter.all(
      'SELECT id FROM ad_index WHERE status = ? ORDER BY id ASC LIMIT ? OFFSET ?',
      ['active', batchSize, offset]
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    const docs = await meili.getDocuments(ids, ['id']);
    const found = new Set(docs.map((d) => Number(d.id)));
    for (const id of ids) {
      if (!found.has(Number(id))) missing.push(id);
    }
    offset += batchSize;
    if (rows.length < batchSize) break;
  }
  return missing;
}

async function findStaleDocIds(adapter, meili = new MeilisearchService(), batchSize = BATCH_SIZE) {
  if (!adapter) return [];
  const available = meili.available || await meili.connect();
  if (!available) return [];

  const stale = [];
  let offset = 0;
  while (true) {
    const rows = adapter.all(
      'SELECT * FROM ad_index WHERE status = ? ORDER BY id ASC LIMIT ? OFFSET ?',
      ['active', batchSize, offset]
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    const docs = await meili.getDocuments(ids, ['id', 'updated_at', 'recovery_score']);
    const meiliMap = new Map(docs.map((d) => [Number(d.id), d]));
    for (const row of rows) {
      const cmp = compareRecord(row, meiliMap.get(Number(row.id)));
      if (!cmp.ok && cmp.reason !== 'missing') stale.push(row.id);
    }
    offset += batchSize;
    if (rows.length < batchSize) break;
  }
  return stale;
}

module.exports = {
  normalizeTs,
  compareRecord,
  checkConsistency,
  findMissingDocIds,
  findStaleDocIds
};
