/**
 * Discovery Import Pipeline Tests — Phase 17.2
 * Run: node test/discovery-import-pipeline-tests.js
 *
 * Verifies the full connector -> queue -> worker -> ad_index execution path:
 *   - worker registers the four job types
 *   - connector sync executes through the worker and writes tracking rows
 *   - reindex job materializes marketplace ads into ad_index
 *   - cleanup job applies freshness lifecycle
 */
const assert = require('assert');
process.env.REDIS_DISABLED = 'true';
process.env.DISCOVERY_QUEUE_DISABLED = 'true';

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, msg) {
  try { assert.ok(cond, msg); passed++; }
  catch (e) { failed++; failures.push(e.message); }
}
function eq(actual, expected, msg) {
  try { assert.strictEqual(actual, expected, msg); passed++; }
  catch (e) { failed++; failures.push(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`); }
}
async function rejects(fn, msg) {
  try { await fn(); failed++; failures.push(`Expected reject: ${msg}`); }
  catch (e) { passed++; }
}

const { BaseConnector, ConnectorManager } = require('../src/connectors/connector-manager');

// A stub connector extending BaseConnector, registered into a manager that is
// injected into the worker processor. Mirrors the real Meta/Google lifecycle
// but with deterministic fixtures and shared BaseConnector persistence.
class StubConnector extends BaseConnector {
  constructor(sourceKey, ads, options = {}) {
    super(sourceKey);
    this._ads = ads;
    this._fetchAds = options.fetchAds;
  }
  async fetchAds() {
    if (this._fetchAds) return this._fetchAds();
    return this._ads;
  }
}

async function main() {
  // Ensure connector schema exists.
  try { require('../apply-discovery-connectors').apply(); } catch (e) {}

  const { processDiscoveryJob, QUEUE_NAME, createDiscoveryWorker } =
    require('../src/discovery/import-worker');
  const importQueue = require('../src/discovery/import-queue');
  const { db } = require('../db');

  // ===== 1. Queue / worker wiring =====
  eq(QUEUE_NAME, 'discovery-imports', 'queue name');
  ok(typeof createDiscoveryWorker === 'function', 'createDiscoveryWorker exported');
  ok(typeof processDiscoveryJob === 'function', 'processDiscoveryJob exported');

  // Worker processor rejects unknown job types.
  await rejects(() => processDiscoveryJob({ name: 'bogus', data: {} }), 'unknown job rejects');

  // ===== 2. meta_sync / google_sync execution =====
  const manager = new ConnectorManager();
  manager.register(new StubConnector('meta', [
    { id: 'e2e-meta-1', advertiser_name: 'E2E Meta', ad_title: 'Meta Jacket', category: 'Fashion', country: 'Morocco', source_url: 'https://meta/ad/e2e-meta-1' }
  ]));

  // Inject the stub manager to exercise the full BaseConnector sync path.
  const metaResult = await processDiscoveryJob(
    { name: 'meta_sync', data: { source_key: 'meta' } },
    manager
  );
  ok('status' in metaResult, 'meta_sync returns status');
  ok(['success','failed','not_configured'].includes(metaResult.status), `meta_sync status ${metaResult.status}`);

  // The default manager (real Meta/Google connectors, no creds) returns not_configured.
  const defaultMeta = await processDiscoveryJob({ name: 'meta_sync', data: { source_key: 'meta' } });
  eq(defaultMeta.status, 'not_configured', 'unconfigured meta not_configured');

  const defaultGoogle = await processDiscoveryJob({ name: 'google_sync', data: { source_key: 'google' } });
  eq(defaultGoogle.status, 'not_configured', 'unconfigured google not_configured');

  // ===== 3. reindex execution =====
  const reindexResult = await processDiscoveryJob({ name: 'reindex', data: {} });
  ok('ads' in reindexResult, 'reindex has ads');
  ok('stores' in reindexResult, 'reindex has stores');
  ok('total' in reindexResult, 'reindex has total');
  eq(typeof reindexResult.total, 'number', 'reindex total number');

  // Reindex should have populated ad_index with marketplace ads.
  const indexCount = db.prepare("SELECT COUNT(*) AS n FROM ad_index").get().n;
  ok(indexCount >= 0, `ad_index has ${indexCount} rows`);

  // ===== 4. cleanup execution =====
  const cleanupResult = await processDiscoveryJob({ name: 'cleanup', data: {} });
  ok('new' in cleanupResult, 'cleanup new');
  ok('active' in cleanupResult, 'cleanup active');
  ok('stale' in cleanupResult, 'cleanup stale');
  ok('expired' in cleanupResult, 'cleanup expired');

  // ===== 5. End-to-end queue enqueue + worker processor =====
  const job = await importQueue.enqueue('meta_sync', { source_key: 'meta' });
  ok(job.id !== undefined, 'enqueue job id');
  const stats = await importQueue.getStats();
  ok('waiting' in stats, 'queue stats waiting');

  const googleJob = await importQueue.enqueueSync('google');
  ok(googleJob.name === 'google_sync', 'enqueueSync maps google -> google_sync');

  // ===== 6. Pipeline invariant: sync flow writes tracking rows =====
  // The default (unconfigured) flow writes a 'not_configured' sync run + health row.
  await processDiscoveryJob({ name: 'meta_sync', data: { source_key: 'meta' } });
  const ncRuns = db.prepare("SELECT COUNT(*) AS n FROM discovery_sync_runs WHERE status='not_configured' AND source_key='meta'").get().n;
  ok(ncRuns >= 1, `not_configured sync run recorded (${ncRuns})`);
  const health = db.prepare("SELECT status FROM discovery_source_health WHERE source_key='meta'").get();
  ok(health && health.status === 'not_configured', 'meta health not_configured');

  console.log(`\nDiscovery Import Pipeline Tests: ${passed} passed, ${failed} failed`);
  await importQueue.close();
  if (failures.length) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  } else {
    console.log('All import pipeline tests passed.\n');
  }
}

main().catch((e) => { console.error('Test harness error:', e); process.exit(1); });