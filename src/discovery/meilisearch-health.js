/**
 * Meilisearch Health — drift monitoring, status, auto-recovery (Phase 17.8B)
 */

const { detectDrift, exceedsDriftThreshold } = require('./meilisearch-drift');
const { checkConsistency } = require('./meilisearch-consistency');
const { isRepairInProgress } = require('./meilisearch-repair');

let repairJobPending = false;

async function getSearchIndexStatus(adapter, meili, sampleSize = 10) {
  if (!meili) {
    return { search_index_status: 'warning', reason: 'meilisearch_unconfigured' };
  }

  const available = meili.available || await meili.connect();
  if (!available) {
    return { search_index_status: 'warning', reason: 'meilisearch_unavailable' };
  }

  if (isRepairInProgress() || repairJobPending) {
    const drift = await detectDrift(adapter, meili);
    return {
      search_index_status: 'repairing',
      drift,
      repair_in_progress: isRepairInProgress(),
      repair_job_pending: repairJobPending
    };
  }

  const drift = await detectDrift(adapter, meili);
  const consistency = await checkConsistency(adapter, meili, sampleSize);

  if (!consistency.ok || exceedsDriftThreshold(drift)) {
    return {
      search_index_status: 'warning',
      drift,
      consistency,
      repair_recommended: true
    };
  }

  return {
    search_index_status: 'healthy',
    drift,
    consistency
  };
}

async function autoRecoverIfNeeded(adapter, meili) {
  if (!adapter || !meili) return null;
  if (isRepairInProgress() || repairJobPending) return { skipped: true, reason: 'repair_active' };

  const available = meili.available || await meili.connect();
  if (!available) return { skipped: true, reason: 'meilisearch_unavailable' };

  const drift = await detectDrift(adapter, meili);
  const consistency = await checkConsistency(adapter, meili, 10);

  const needsRepair =
    (drift.missingInMeili > 0 && exceedsDriftThreshold(drift)) ||
    (!consistency.ok && consistency.mismatches && consistency.mismatches.length > 0);

  if (!needsRepair) return { skipped: true, reason: 'within_threshold' };

  const queue = require('./meilisearch-queue');
  repairJobPending = true;
  const ids = consistency.mismatches ? consistency.mismatches.map((m) => m.id) : [];
  const job = await queue.enqueueMeiliRepair({
    reason: drift.missingInMeili > 0 ? 'drift_threshold' : 'consistency_mismatch',
    ids: ids.length ? ids : undefined
  });
  return { enqueued: true, job, drift, consistency };
}

function clearRepairJobPending() {
  repairJobPending = false;
}

module.exports = {
  getSearchIndexStatus,
  autoRecoverIfNeeded,
  clearRepairJobPending,
  isRepairJobPending: () => repairJobPending
};
