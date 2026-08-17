/**
 * Discovery Connector Routes — Adnazo Discovery (Phase 17.2 / Phase 5)
 *
 * Admin-facing provider monitoring and sync control.
 * Mounted at /api/discovery/connectors.
 */
const { Router } = require('express');
const connectorAnalytics = require('../../discovery/connector-analytics');
const freshness = require('../../discovery/freshness-service');
const importQueue = require('../../discovery/import-queue');
const { buildAdProviderManager } = require('../../providers');
const sourceCompliance = require('../../compliance/source-compliance');
const { auth, requireAdmin } = require('../../middleware/auth');

const router = Router();

router.use(auth, requireAdmin);

function buildManager() {
  return buildAdProviderManager();
}

// GET /api/discovery/connectors — compliance report + registered providers
router.get('/', async (req, res) => {
  const manager = buildManager();
  const authResults = await manager.authenticateAll();
  res.json({
    success: true,
    sources: sourceCompliance.getComplianceReport(),
    providers: manager.listProviders(),
    authentication: authResults,
  });
});

// GET /api/discovery/connectors/dashboard — monitoring dashboard
router.get('/dashboard', async (req, res) => {
  const [stats, queueStats] = await Promise.all([
    Promise.resolve(connectorAnalytics.summary()),
    importQueue.getStats().catch(() => ({})),
  ]);
  res.json({
    success: true,
    data: {
      ...stats,
      queue: queueStats,
      freshness: freshness.getFreshnessSummary(),
      monitored_at: new Date().toISOString(),
    },
  });
});

// GET /api/discovery/connectors/health — per-provider health
router.get('/health', (req, res) => {
  res.json({ success: true, health: connectorAnalytics.getSourceHealth() });
});

// GET /api/discovery/connectors/freshness
router.get('/freshness', (req, res) => {
  res.json({ success: true, freshness: freshness.getFreshnessSummary() });
});

// GET /api/discovery/connectors/monitoring — alias for dashboard (Phase 5)
router.get('/monitoring', async (req, res) => {
  const manager = buildManager();
  const queueStats = await importQueue.getStats().catch(() => ({}));
  res.json({
    success: true,
    providers: manager.listProviders(),
    import_counts: connectorAnalytics.getImportCounts(),
    sync_stats: connectorAnalytics.getSyncStats(),
    source_health: connectorAnalytics.getSourceHealth(),
    queue: queueStats,
  });
});

// POST /api/discovery/connectors/sync/:sourceKey
router.post('/sync/:sourceKey', async (req, res) => {
  const sourceKey = sourceCompliance.normalizeSourceKey(req.params.sourceKey);
  if (!sourceCompliance.isAllowedSource(sourceKey)) {
    return res.status(400).json({ success: false, error: `Unsupported source: ${sourceKey}` });
  }
  const { syncProvider } = require('../../providers');
  const result = await syncProvider(sourceKey);
  res.json({ success: true, result });
});

// POST /api/discovery/connectors/enqueue/:sourceKey
router.post('/enqueue/:sourceKey', async (req, res) => {
  const sourceKey = sourceCompliance.normalizeSourceKey(req.params.sourceKey);
  try {
    const job = await importQueue.enqueueSync(sourceKey);
    res.json({ success: true, job });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// GET /api/discovery/connectors/queue
router.get('/queue', async (req, res) => {
  const stats = await importQueue.getStats();
  res.json({ success: true, stats });
});

module.exports = router;
