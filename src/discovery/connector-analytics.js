/**
 * Discovery Connector Analytics — Adnazo Discovery (Phase 17.2)
 *
 * Tracks import lifecycle metrics:
 *   ads_imported, ads_updated, ads_removed,
 *   source_health, sync_duration, sync_failures
 *
 * Reads from the connector tracking tables (discovery_sync_runs,
 * discovery_import_logs, discovery_source_health) via SQLite.
 */
const { createSqliteAdapter } = require('./sqlite-adapter');
const { db } = require('../../db');

const adapter = createSqliteAdapter(db);

function _count(sql, params = []) {
  const row = adapter.get(sql, params);
  return row && row.count ? Number(row.count) : 0;
}

function getImportCounts() {
  const imported = _count("SELECT COUNT(*) AS count FROM discovery_import_logs WHERE import_timestamp IS NOT NULL");
  const updated = _count("SELECT COUNT(*) AS count FROM discovery_import_logs WHERE last_sync_timestamp IS NOT NULL");
  const removed = _count("SELECT COUNT(*) AS count FROM discovery_import_logs WHERE status = 'expired'");
  return { ads_imported: imported, ads_updated: updated, ads_removed: removed };
}

function getSyncStats() {
  const successes = _count("SELECT COUNT(*) AS count FROM discovery_sync_runs WHERE status = 'success'");
  const failures = _count("SELECT COUNT(*) AS count FROM discovery_sync_runs WHERE status IN ('failed','partial')");
  const durations = adapter.all("SELECT source_key, AVG(duration_ms) AS avg_ms FROM discovery_sync_runs GROUP BY source_key");
  return { sync_failures: failures, successes, avg_durations_ms: durations };
}

function getSourceHealth() {
  return adapter.all(
    `SELECT s.source_key, s.display_name, s.is_active,
            COALESCE(h.status, 'not_configured') AS health_status,
            h.last_sync_at, h.last_error, h.consecutive_failures
     FROM discovery_sources s
     LEFT JOIN discovery_source_health h ON h.source_key = s.source_key`
  );
}

function summary() {
  return {
    ...getImportCounts(),
    ...getSyncStats(),
    source_health: getSourceHealth()
  };
}

module.exports = {
  getImportCounts,
  getSyncStats,
  getSourceHealth,
  summary
};