/**
 * Ad Freshness Service — Adnazo Discovery (Phase 17.2)
 *
 * Tracks the freshness lifecycle of imported ads:
 *   new -> active -> stale -> expired
 *
 * Pure + DB-backed. The classification function is pure for unit testing;
 * the `apply()` method persists status updates to `discovery_import_logs`.
 */
const { createSqliteAdapter } = require('./sqlite-adapter');
const { db } = require('../../db');

const adapter = createSqliteAdapter(db);

const STALE_AFTER_DAYS = 30;
const EXPIRE_AFTER_DAYS = 90;

function daysSince(isoTimestamp, now = Date.now()) {
  if (!isoTimestamp) return Infinity;
  const t = new Date(isoTimestamp).getTime();
  if (Number.isNaN(t)) return Infinity;
  return Math.max(0, (now - t) / (1000 * 60 * 60 * 24));
}

/**
 * Classify freshness based on age in days.
 * Returns one of: new, active, stale, expired.
 */
function classifyFreshness(ageDays) {
  if (!Number.isFinite(ageDays) || ageDays < 0) return 'new';
  if (ageDays < 1) return 'new';
  if (ageDays < STALE_AFTER_DAYS) return 'active';
  if (ageDays < EXPIRE_AFTER_DAYS) return 'stale';
  return 'expired';
}

/**
 * Apply freshness status to all import logs based on last_sync_timestamp.
 * Returns counts by status.
 */
function applyFreshness(now = Date.now()) {
  const rows = adapter.all('SELECT id, last_sync_timestamp FROM discovery_import_logs');
  const counts = { new: 0, active: 0, stale: 0, expired: 0 };
  for (const row of rows) {
    const age = daysSince(row.last_sync_timestamp, now);
    const status = classifyFreshness(age);
    counts[status]++;
    adapter.run('UPDATE discovery_import_logs SET status = ? WHERE id = ?', [status, row.id]);
  }
  return counts;
}

function getFreshnessSummary() {
  const rows = adapter.all('SELECT status, COUNT(*) AS count FROM discovery_import_logs GROUP BY status');
  const summary = { new: 0, active: 0, stale: 0, expired: 0 };
  for (const row of rows) {
    if (row.status in summary) summary[row.status] = Number(row.count);
  }
  return summary;
}

module.exports = {
  STALE_AFTER_DAYS,
  EXPIRE_AFTER_DAYS,
  daysSince,
  classifyFreshness,
  applyFreshness,
  getFreshnessSummary
};