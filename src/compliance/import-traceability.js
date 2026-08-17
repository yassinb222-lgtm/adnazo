/**
 * Import Traceability — Adnazo Compliance Layer (Phase 5)
 *
 * Every imported ad must be traceable to a legal source.
 * No anonymous imports. No scraping markers allowed.
 */
const { createSqliteAdapter } = require('../discovery/sqlite-adapter');
const { db } = require('../../db');
const sourceCompliance = require('./source-compliance');

const adapter = createSqliteAdapter(db);

function recordImportTrace(entry = {}) {
  const provider = sourceCompliance.normalizeSourceKey(entry.provider || entry.source_platform);
  sourceCompliance.assertLegalSource(provider);

  if (!entry.external_id) {
    throw new Error('Compliance: external_id required for traceability');
  }
  if (!entry.source_url && !entry.attribution) {
    throw new Error('Compliance: source_url or attribution required — no anonymous imports');
  }
  if (entry.scraped || entry.scraped_from || entry.browser_automation) {
    throw new Error('Compliance: scraping/browser automation markers rejected');
  }

  const now = new Date().toISOString();
  const trace = {
    provider,
    external_id: String(entry.external_id),
    source_url: entry.source_url || null,
    import_timestamp: entry.imported_at || entry.import_timestamp || now,
    advertiser_name: entry.advertiser_name || null,
    status: entry.status || 'active',
  };

  adapter.run(
    `INSERT INTO discovery_import_logs
       (source_key, source_platform, external_id, source_url, advertiser_name, import_timestamp, last_sync_timestamp, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(source_platform, external_id) DO UPDATE SET
       source_url = excluded.source_url,
       advertiser_name = excluded.advertiser_name,
       last_sync_timestamp = excluded.last_sync_timestamp,
       status = excluded.status`,
    [
      trace.provider,
      trace.provider,
      trace.external_id,
      trace.source_url,
      trace.advertiser_name,
      trace.import_timestamp,
      trace.import_timestamp,
      trace.status,
    ]
  );

  return trace;
}

function getTrace(provider, externalId) {
  return adapter.get(
    'SELECT * FROM discovery_import_logs WHERE source_platform = ? AND external_id = ?',
    [sourceCompliance.normalizeSourceKey(provider), String(externalId)]
  );
}

function listTracesByProvider(provider, limit = 50) {
  return adapter.all(
    'SELECT * FROM discovery_import_logs WHERE source_platform = ? ORDER BY import_timestamp DESC LIMIT ?',
    [sourceCompliance.normalizeSourceKey(provider), limit]
  );
}

module.exports = {
  recordImportTrace,
  getTrace,
  listTracesByProvider,
};
