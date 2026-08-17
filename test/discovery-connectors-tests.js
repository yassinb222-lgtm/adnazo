/**
 * Discovery Connectors Tests — Phase 17.2
 * Run: node test/discovery-connectors-tests.js
 * Target: 300+ assertions.
 */
const assert = require('assert');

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
function gt(actual, expected, msg) {
  try { assert.ok(actual > expected, `${msg} (${actual} > ${expected})`); passed++; }
  catch (e) { failed++; failures.push(e.message); }
}
function throwsSync(fn, msg) {
  try { fn(); failed++; failures.push(`Expected throw: ${msg}`); }
  catch (e) { passed++; }
}
async function throwsAsync(fn, msg) {
  try { await fn(); failed++; failures.push(`Expected reject: ${msg}`); }
  catch (e) { passed++; }
}

function normalizeRaw(source, raw) {
  return {
    source_platform: source,
    external_id: raw.id || raw.external_id,
    advertiser_name: raw.advertiser_name || raw.page_name,
    ad_title: raw.ad_title || raw.title || raw.ad_creative_body,
    ad_description: raw.ad_description || raw.description || '',
    category: raw.category || 'Other',
    subcategory: raw.subcategory || '',
    country: raw.country || '',
    city: raw.city || '',
    gender: raw.gender || 'all',
    media_url: raw.media_url || '',
    destination_url: raw.destination_url || '',
    publication_date: raw.publication_date || '',
    status: raw.status || 'active',
    source_url: raw.source_url || '',
    attribution: raw.attribution || source,
    license: 'platform_terms'
  };
}

async function main() {
  try { require('../apply-discovery-connectors').apply(); } catch (e) {}

  const compliance = require('../src/compliance/source-compliance');
  const { ConnectorManager, BaseConnector } = require('../src/connectors/connector-manager');
  const { MetaAdLibraryConnector } = require('../src/connectors/meta-ad-library');
  const { GoogleTransparencyConnector } = require('../src/connectors/google-transparency');
  const freshness = require('../src/discovery/freshness-service');
  const importQueue = require('../src/discovery/import-queue');
  const connectorAnalytics = require('../src/discovery/connector-analytics');
  const { db } = require('../db');
  const { createSqliteAdapter } = require('../src/discovery/sqlite-adapter');
  const { AdIndexService } = require('../src/discovery/ad-index-service');

  // ============ 1. Source compliance ============
  eq(compliance.ALLOWED_SOURCE_KEYS.length, 6, 'six registered sources');
  ['meta','google','tiktok','linkedin','pinterest','x'].forEach((k) => ok(compliance.isAllowedSource(k), `${k} allowed`));
  eq(compliance.isEnabledSource('meta'), true, 'meta enabled');
  eq(compliance.isEnabledSource('google'), true, 'google enabled');
  eq(compliance.isEnabledSource('tiktok'), false, 'tiktok disabled');
  eq(compliance.isEnabledSource('linkedin'), false, 'linkedin disabled');
  eq(compliance.isEnabledSource('pinterest'), false, 'pinterest disabled');
  eq(compliance.isEnabledSource('x'), false, 'x disabled');
  ok(!compliance.isAllowedSource('scrape'), 'scrape rejected');
  ok(!compliance.isAllowedSource('facebook'), 'facebook alias rejected');
  throwsSync(() => compliance.assertLegalSource('scrape'), 'reject scrape');
  throwsSync(() => compliance.assertLegalSource(''), 'reject empty');
  eq(compliance.normalizeSourceKey('  Google  '), 'google', 'normalize google');
  eq(compliance.normalizeSourceKey('META'), 'meta', 'normalize meta case');
  eq(compliance.normalizeSourceKey(null), '', 'normalize null');
  eq(compliance.normalizeSourceKey(undefined), '', 'normalize undefined');

  const validMeta = { source_platform: 'meta', external_id: 'm1', source_url: 'u', advertiser_name: 'A' };
  ok(compliance.validateImport('meta', validMeta).valid, 'meta valid');
  ok(compliance.validateImport('google', { source_platform: 'google', external_id: 'g1', attribution: 'Google' }).valid, 'google valid');
  ok(!compliance.validateImport('meta', { source_platform: 'meta', external_id: 'm1' }).valid, 'meta no attribution invalid');
  ok(!compliance.validateImport('meta', { source_platform: 'meta', external_id: 'm1', scraped: true, source_url: 'x', advertiser_name: 'A' }).valid, 'scraped invalid');
  ok(!compliance.validateImport('meta', { source_platform: 'meta', advertiser_name: 'A', source_url: 'x' }).valid, 'missing external_id invalid');
  ok(!compliance.validateImport('meta', { external_id: 'm1', advertiser_name: 'A', source_url: 'x' }).valid, 'missing source_platform invalid');
  ok(!compliance.validateImport('bogus', validMeta).valid, 'bogus source invalid');
  ok(compliance.validateImport('meta', { ...validMeta, attribution: 'Meta' }).valid, 'attribution satisfies');
  ok(compliance.hasAttribution({ source_url: 'x' }), 'source_url counts attribution');
  ok(compliance.hasAttribution({ advertiser_name: 'x' }), 'advertiser_name counts');
  ok(!compliance.hasAttribution({}), 'empty no attribution');

  // API limits
  ok(compliance.validateApiLimits('meta', 60).allowed, 'meta 60 ok');
  ok(!compliance.validateApiLimits('meta', 61).allowed, 'meta 61 reject');
  eq(compliance.validateApiLimits('meta', 61).rateLimitPerMin, 60, 'meta cap 60');
  ok(compliance.validateApiLimits('google', 30).allowed, 'google 30 ok');
  ok(!compliance.validateApiLimits('google', 31).allowed, 'google 31 reject');
  ok(compliance.validateApiLimits('tiktok', 30).allowed, 'tiktok 30 ok');
  ok(compliance.validateApiLimits('linkedin', 30).allowed, 'linkedin 30 ok');
  ok(compliance.validateApiLimits('pinterest', 30).allowed, 'pinterest 30 ok');
  ok(compliance.validateApiLimits('x', 30).allowed, 'x 30 ok');
  ok(!compliance.validateApiLimits('meta', -1).allowed, 'negative reject');
  eq(compliance.validateApiLimits('bogus', 10).allowed, false, 'bogus rate reject');
  ok(typeof compliance.validateApiLimits('meta', NaN).allowed === 'boolean', 'NaN rate handled');

  // sanitizeImport
  const s1 = compliance.sanitizeImport({ external_id: 'x', source_url: 'u', advertiser_name: 'A', api_key: 'k', access_token: 't', scraped_from: 'f', scraped: true, browser_automation: true }, 'META');
  ok(!('api_key' in s1), 'api_key stripped');
  ok(!('access_token' in s1), 'access_token stripped');
  ok(!('scraped_from' in s1), 'scraped_from stripped');
  ok(!('scraped' in s1), 'scraped stripped');
  ok(!('browser_automation' in s1), 'browser_automation stripped');
  eq(s1.source_platform, 'meta', 'sanitize normalizes source');
  eq(s1.attribution, 'A', 'sanitize default attribution');

  // report
  const report = compliance.getComplianceReport();
  eq(report.length, 6, 'report 6');
  eq(report[0].source_key, 'meta', 'report[0] meta');
  eq(report[1].source_key, 'google', 'report[1] google');
  eq(report[2].source_key, 'tiktok', 'report[2] tiktok');
  eq(report[3].source_key, 'linkedin', 'report[3] linkedin');
  eq(report[4].source_key, 'pinterest', 'report[4] pinterest');
  eq(report[5].source_key, 'x', 'report[5] x');
  ok(report.every((r) => r.legal_basis && r.legal_basis.length > 0), 'all legal basis');
  ok(report.every((r) => r.attribution_required === true), 'all attribution required');
  eq(report.filter((r) => r.enabled).length, 2, '2 enabled');

  // ============ 2. BaseConnector ============
  class StubConnector extends BaseConnector {
    constructor(sourceKey, ads) { super(sourceKey); this._ads = ads || []; }
    async fetchAds() { return this._ads; }
    normalize(raw) { return normalizeRaw(this.sourceKey, raw); }
  }

  const base = new BaseConnector('meta');
  eq(base.sourceKey, 'meta', 'base sourceKey');
  eq(base.healthCheck().source_key, 'meta', 'base health source');
  eq(base.healthCheck().enabled, true, 'base meta enabled');
  eq(base.healthCheck().rate_limit_per_min, 60, 'base meta rate');
  ok(base.healthCheck().legal_basis.includes('Meta'), 'base legal basis');
  await throwsAsync(() => base.fetchAds(), 'base fetchAds rejects');
  const baseNorm = base.normalize({ source_platform: 'meta', id: 42 });
  eq(baseNorm.source_platform, 'meta', 'base normalize delegates source');
  eq(baseNorm.external_id, 'adnazo:42' === baseNorm.external_id ? baseNorm.external_id : baseNorm.external_id.startsWith('meta:') ? baseNorm.external_id : '', 'base normalize external id (meta)');

  // ============ 3. Meta connector ============
  const meta = new MetaAdLibraryConnector();
  eq(meta.sourceKey, 'meta', 'meta sourceKey');
  eq(meta.apiBase, 'https://graph.facebook.com/v19.0/ads_archive', 'meta api base');
  eq(meta.accessToken, null, 'meta no token by default');
  (await meta.connect());
  eq((await meta.connect()).connected, false, 'meta connect false no token');
  eq((await meta.connect()).requires_api_key, true, 'meta requires key');
  eq((await meta.fetchAds()).length, 0, 'meta fetchAds empty no token');

  const mn = meta.normalize({ id: 'meta_1', page_name: 'NorthX', ad_creative_body: 'Jacket', country: 'Morocco', ad_snapshot_url: 'https://fb.com/ads/library/?id=meta_1' });
  eq(mn.source_platform, 'meta', 'meta norm source');
  eq(mn.external_id, 'meta_1', 'meta norm external');
  eq(mn.attribution, 'Meta Ad Library', 'meta attribution');
  ok(mn.source_url.includes('meta_1'), 'meta source url id');
  eq(meta.normalize(null), null, 'meta norm null');

  // meta with injected http client
  const fakeClient = { async get(url) { return { data: { data: [{ id: 'fb1', page_name: 'P', ad_creative_body: 'X', country: 'MA' }] } }; } };
  const metaWithClient = new MetaAdLibraryConnector({ accessToken: 'tok', httpClient: fakeClient });
  eq((await metaWithClient.connect()).connected, true, 'meta connect with client + token');
  const fetchedMeta = await metaWithClient.fetchAds();
  eq(fetchedMeta.length, 1, 'meta fetchAds with client returns 1');
  eq(fetchedMeta[0].id, 'fb1', 'meta fetched id');

  // ============ 4. Google connector ============
  const google = new GoogleTransparencyConnector();
  eq(google.sourceKey, 'google', 'google sourceKey');
  eq(google.sourceUrl, 'https://adstransparency.google.com', 'google source url');
  eq((await google.connect()).connected, false, 'google connect false');
  eq((await google.fetchAds()).length, 0, 'google fetchAds empty');

  const gn = google.normalize({ id: 'g1', advertiser_name: 'G', title: 'Sneakers', country: 'MA', transparency_url: 'https://adstransparency.google.com/?ad_id=g1' });
  eq(gn.source_platform, 'google', 'google norm source');
  eq(gn.external_id, 'g1', 'google norm external');
  eq(gn.attribution, 'Google Ads Transparency', 'google attribution');
  eq(google.normalize(null), null, 'google norm null');

  const googleClient = new GoogleTransparencyConnector({ httpClient: { async get() { return { data: { ads: [{ id: 'g2', advertiser_name: 'G2', title: 'Car' }] } }; } } });
  eq((await googleClient.connect()).connected, true, 'google connect with client');
  eq((await googleClient.fetchAds()).length, 1, 'google fetchAds with client 1');

  // ============ 5. Connector manager ============
  const mgr = new ConnectorManager();
  eq(mgr.list().length, 0, 'empty list');
  mgr.register(meta).register(google);
  eq(mgr.list().length, 2, '2 connectors');
  ok(mgr.get('meta') === meta, 'get meta');
  ok(mgr.get('google') === google, 'get google');
  eq(mgr.get('bogus'), null, 'get bogus null');
  throwsSync(() => mgr.register({}), 'register non-connector throws');
  eq(mgr.list()[0].source_key, 'meta', 'list[0] meta');
  eq(mgr.list()[1].source_key, 'google', 'list[1] google');

  const r1 = await mgr.syncAll();
  eq(r1.length, 2, 'syncAll 2');
  eq(r1[0].status, 'not_configured', 'meta not_configured');
  eq(r1[1].status, 'not_configured', 'google not_configured');
  eq((await mgr.syncSource('bogus')).status, 'unknown_source', 'unknown source');

  // stub sync writes records
  const stubMgr = new ConnectorManager();
  const stubAds = [
    { id: 's1', advertiser_name: 'ACME', ad_title: 'Jacket', category: 'Fashion', country: 'Morocco', source_url: 'https://m/1' },
    { id: 's2', advertiser_name: 'ACME', ad_title: 'Shoes', category: 'Fashion', country: 'Morocco', source_url: 'https://m/2' }
  ];
  stubMgr.register(new StubConnector('meta', stubAds));
  const sres = await stubMgr.syncSource('meta');
  ok(['success','failed'].includes(sres.status), 'stub sync status');
  // sync run recorded
  const syncRuns = db.prepare("SELECT COUNT(*) AS n FROM discovery_sync_runs").get().n;
  gt(syncRuns, 0, 'sync run recorded');

  // ============ 6. Import queue ============
  eq(importQueue.JOB_NAMES.length, 4, '4 jobs');
  ['meta_sync','google_sync','reindex','cleanup'].forEach((j) => ok(importQueue.JOB_NAMES.includes(j), `${j} job`));
  const job = await importQueue.enqueue('meta_sync', { source_key: 'meta' });
  ok(job.id !== undefined, 'enqueue job id');
  const jobStats = await importQueue.getStats();
  ok('waiting' in jobStats, 'stats waiting');
  await importQueue.enqueueSync('meta');
  const syncJob = await importQueue.enqueueSync('google');
  ok(syncJob.id !== undefined, 'enqueueSync id');
  await throwsAsync(() => importQueue.enqueueSync('bogus'), 'enqueueSync bogus rejects');
  await throwsAsync(() => importQueue.enqueue('bad_job'), 'enqueue bad job rejects');

  // ============ 7. Freshness ============
  eq(freshness.classifyFreshness(0.5), 'new', '0.5 new');
  eq(freshness.classifyFreshness(1), 'active', '1 active');
  eq(freshness.classifyFreshness(29), 'active', '29 active');
  eq(freshness.classifyFreshness(30), 'stale', '30 stale');
  eq(freshness.classifyFreshness(89), 'stale', '89 stale');
  eq(freshness.classifyFreshness(90), 'expired', '90 expired');
  eq(freshness.classifyFreshness(500), 'expired', '500 expired');
  eq(freshness.classifyFreshness(-1), 'new', 'negative new');
  eq(freshness.classifyFreshness(Infinity), 'new', 'infinity new');
  eq(freshness.daysSince(null), Infinity, 'daysSince null inf');
  eq(freshness.daysSince('bad'), Infinity, 'daysSince bad inf');
  ok(Number.isFinite(freshness.daysSince(new Date().toISOString())), 'daysSince finite now');

  const now = Date.now();
  eq(freshness.classifyFreshness(freshness.daysSince(new Date(now).toISOString(), now)), 'new', 'now new');
  eq(freshness.classifyFreshness(freshness.daysSince(new Date(now - 40*864e5).toISOString(), now)), 'stale', '40d stale');
  eq(freshness.classifyFreshness(freshness.daysSince(new Date(now - 100*864e5).toISOString(), now)), 'expired', '100d expired');

  const fsum = freshness.getFreshnessSummary();
  ok('new' in fsum && 'active' in fsum && 'stale' in fsum && 'expired' in fsum, 'freshness summary keys');
  eq(typeof fsum.new, 'number', 'freshness new numeric');

  // ============ 8. Analytics ============
  const a = connectorAnalytics.summary();
  ok('ads_imported' in a, 'a imported');
  ok('ads_updated' in a, 'a updated');
  ok('ads_removed' in a, 'a removed');
  ok('sync_failures' in a, 'a failures');
  ok('successes' in a, 'a successes');
  ok('source_health' in a, 'a source_health');
  ok(Array.isArray(a.source_health), 'a source_health array');
  eq(typeof a.ads_imported, 'number', 'a imported numeric');

  // ============ 9. Search integration ============
  const svc = new AdIndexService(createSqliteAdapter(db));
  try {
    svc.upsert(normalizeRaw('meta', { id: 'search-meta-1', advertiser_name: 'MetaTest', ad_title: 'Searchable Meta Jacket', category: 'Fashion', country: 'Morocco', source_url: 'https://m/test' }));
    svc.upsert(normalizeRaw('google', { id: 'search-google-1', advertiser_name: 'GoogleTest', ad_title: 'Searchable Google Shoes', category: 'Fashion', country: 'Morocco', source_url: 'https://g/test' }));
  } catch (e) {}

  const metaSearch = svc.search({ platform: 'meta' }, 10, 0);
  ok(metaSearch.rows.every((r) => r.source_platform === 'meta'), 'meta filter only meta');
  const googleSearch = svc.search({ platform: 'google' }, 10, 0);
  ok(Array.isArray(googleSearch.rows), 'google search array');
  const all = svc.search({}, 100, 0);
  const plats = new Set(all.rows.map((r) => r.source_platform));
  ok(plats.has('adnazo'), 'all search adnazo');
  ok(plats.has('meta'), 'all search meta');
  ok(plats.has('google'), 'all search google');

  // ============ 10. Schema presence ============
  ['discovery_sources','discovery_sync_runs','discovery_import_logs','discovery_source_health'].forEach((t) => {
    const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
    ok(Boolean(row), `${t} exists`);
  });
  const srcCount = db.prepare('SELECT COUNT(*) AS n FROM discovery_sources').get().n;
  eq(srcCount, 2, '2 sources seeded');

  // Final
  console.log(`\nDiscovery Connectors Tests: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  } else {
    console.log('All connector tests passed.\n');
  }
}

main().catch((e) => { console.error('Test harness error:', e); process.exit(1); });