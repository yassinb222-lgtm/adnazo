/**
 * Meilisearch Drift Detector — SQLite vs Meilisearch counts (Phase 17.8B)
 */

const DEFAULT_DRIFT_THRESHOLD = 5;

async function detectDrift(adapter, meili) {
  if (!adapter) {
    return { sqliteCount: 0, meiliCount: 0, drift: 0, driftAbs: 0, hasDrift: false, skipped: true };
  }

  const sqliteRow = adapter.get("SELECT COUNT(*) AS count FROM ad_index WHERE status = 'active'");
  const sqliteCount = sqliteRow ? Number(sqliteRow.count) : 0;

  let meiliCount = 0;
  if (meili) {
    const available = meili.available || await meili.connect();
    if (available) {
      const stats = await meili.getIndexStats();
      meiliCount = stats.numberOfDocuments || 0;
    }
  }

  const drift = sqliteCount - meiliCount;
  return {
    sqliteCount,
    meiliCount,
    drift,
    driftAbs: Math.abs(drift),
    hasDrift: drift !== 0,
    missingInMeili: drift > 0 ? drift : 0,
    extraInMeili: drift < 0 ? Math.abs(drift) : 0
  };
}

function exceedsDriftThreshold(driftResult, threshold = DEFAULT_DRIFT_THRESHOLD) {
  const limit = parseInt(process.env.MEILI_DRIFT_THRESHOLD || String(threshold), 10);
  return (driftResult.driftAbs || 0) >= limit;
}

module.exports = {
  DEFAULT_DRIFT_THRESHOLD,
  detectDrift,
  exceedsDriftThreshold
};
