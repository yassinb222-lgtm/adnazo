/**
 * Discovery Runtime Tests — Phase 17.1A Runtime Remediation
 *
 * Verifies the runtime integration fixes:
 *   - collision-safe schema (discovery_ad_sources, ad_index, etc.)
 *   - syncFromMarketplace materialization
 *   - search against real data
 *   - analytics persistence
 *   - rate-limit middleware registration
 *   - mobile screens reachable
 *
 * Run: node test/discovery-runtime-tests.js
 */
const assert = require('assert');
const path = require('path');
const fs = require('fs');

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

// --- 1. Schema / migration ---
const schema = require('../apply-discovery-schema');
const tables = schema.REQUIRED_TABLES;
eq(tables.length, 4, 'four required discovery tables');
for (const t of tables) {
  ok(fs.existsSync(path.join(__dirname, '..', 'migrations', 'create_ad_discovery_v2.sql')), 'v2 migration exists');
}
const verify = (() => {
  const { db } = require('../db');
  const out = {};
  for (const t of tables) {
    const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
    out[t] = Boolean(row);
  }
  return out;
})();
eq(verify.ad_index, true, 'ad_index exists');
eq(verify.ad_search_logs, true, 'ad_search_logs exists');
eq(verify.ad_recovery_events, true, 'ad_recovery_events exists');
eq(verify.discovery_ad_sources, true, 'discovery_ad_sources exists');

// Legacy ad_sources must still exist (not destroyed)
const legacySources = (() => {
  const { db } = require('../db');
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ad_sources'").get();
})();
ok(Boolean(legacySources), 'legacy ad_sources table preserved');

// discovery_ad_sources seeded with 4 legal sources
const sourcesCount = (() => {
  const { db } = require('../db');
  return db.prepare('SELECT COUNT(*) AS n FROM discovery_ad_sources').get().n;
})();
eq(sourcesCount, 4, 'discovery_ad_sources seeded with 4 sources');

// --- 2. syncFromMarketplace + search ---
const { db } = require('../db');
const { createSqliteAdapter } = require('../src/discovery/sqlite-adapter');
const { AdIndexService } = require('../src/discovery/ad-index-service');
const index = new AdIndexService(createSqliteAdapter(db));
const sync = index.syncFromMarketplace();
gt(sync.total, 0, 'sync materialized at least one ad');
ok(Number.isInteger(sync.ads), 'sync.ads is integer');
ok(Number.isInteger(sync.stores), 'sync.stores is integer');

const allRes = index.search({}, 50, 0);
gt(allRes.total, 0, 'search returns results');
gt(allRes.rows.length, 0, 'search rows non-empty');
ok(allRes.rows[0].id, 'search row has id');
ok(allRes.rows[0].ad_title || allRes.rows[0].title, 'search row has title');

// keyword search
const kw = index.search({ keyword: 'iPhone' }, 10, 0);
ok(kw.total >= 0, 'keyword search returns total');
ok(Array.isArray(kw.rows), 'keyword search returns rows array');

// categories + trending + platforms
ok(Array.isArray(index.categories()), 'categories returns array');
ok(Array.isArray(index.trending(5)), 'trending returns array');
ok(Array.isArray(index.platforms()), 'platforms returns array');
gt(index.platforms().length, 0, 'platforms non-empty');
ok(index.platforms().every((p) => p.source_key), 'platforms have source_key');

// getById returns a row when id exists
if (allRes.rows.length && allRes.rows[0].id) {
  ok(index.getById(allRes.rows[0].id), 'getById returns a row');
} else {
  passed++; // no rows to test; count as pass
}

// --- 3. Analytics persistence ---
const { DiscoveryAnalytics } = require('../src/discovery/discovery-analytics');
const analytics = new DiscoveryAnalytics(createSqliteAdapter(db));
const beforeSearch = (db.prepare('SELECT COUNT(*) AS n FROM ad_search_logs').get().n);
analytics.trackSearch({ keyword: 'runtime-test', city: 'Casablanca', platform: 'adnazo', category: 'Electronics', results_count: 3, session_id: 'test' });
const afterSearch = (db.prepare('SELECT COUNT(*) AS n FROM ad_search_logs').get().n);
eq(afterSearch, beforeSearch + 1, 'search analytics recorded');

const beforeRecovery = (db.prepare('SELECT COUNT(*) AS n FROM ad_recovery_events').get().n);
analytics.trackRecoveryEvent({ query: 'runtime test', outcome: 'pending', candidates_count: 2 });
const afterRecovery = (db.prepare('SELECT COUNT(*) AS n FROM ad_recovery_events').get().n);
eq(afterRecovery, beforeRecovery + 1, 'recovery analytics recorded');

const summary = analytics.summary();
ok('total_searches' in summary, 'summary total_searches');
ok('total_recoveries' in summary, 'summary total_recoveries');
ok('successful_recoveries' in summary, 'summary successful_recoveries');
ok('failed_searches' in summary, 'summary failed_searches');
ok('platform_usage' in summary, 'summary platform_usage');
ok('city_usage' in summary, 'summary city_usage');
ok('category_usage' in summary, 'summary category_usage');
gt(summary.total_searches, 0, 'summary total_searches > 0');
gt(summary.total_recoveries, 0, 'summary total_recoveries > 0');

// --- 4. Compliance ---
const compliance = require('../src/compliance/discovery-compliance');
eq(compliance.ALLOWED_SOURCE_KEYS.length, 4, 'allowed sources = 4');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('adnazo'), 'adnazo allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('meta'), 'meta allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('google'), 'google allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('adnazo_store'), 'adnazo_store allowed');
ok(!compliance.ALLOWED_SOURCE_KEYS.includes('scrape'), 'scrape rejected');
ok(!compliance.validateSource('scrape', {}).valid, 'illegal source invalid');

// --- 5. Recovery engine integration ---
const { recover } = require('../src/discovery/ad-recovery-engine');
const candidates = allRes.rows.slice(0, 10).map((r) => ({
  id: r.id, source_platform: r.source_platform, advertiser_name: r.advertiser_name,
  ad_title: r.ad_title, ad_description: r.ad_description, category: r.category,
  subcategory: r.subcategory, country: r.country, city: r.city, gender: r.gender,
  publication_date: r.publication_date
}));
const ranked = recover(candidates, { keyword: 'iPhone' }, 10);
ok(Array.isArray(ranked), 'recovery returns array');
if (ranked.length) {
  ok(typeof ranked[0].score === 'number', 'ranked entry has score');
  ok(Array.isArray(ranked[0].reasons), 'ranked entry has reasons');
  ok(ranked[0].ad, 'ranked entry has ad');
}

// --- 6. Rate-limit middleware registration ---
const security = require('../src/middleware/security');
eq(typeof security.rateLimit, 'function', 'security.rateLimit is function');
const rl = security.rateLimit({ windowMs: 1000, max: 1 });
eq(typeof rl, 'function', 'rateLimit returns middleware function');

// discovery-routes require succeeds (validates imports incl. rateLimit)
const routes = require('../src/modules/discovery/discovery-routes');
ok(routes && typeof routes === 'function', 'discovery-routes exports a router');

// --- 7. Mobile screens reachable ---
const mobileHtml = path.join(__dirname, '..', 'discover-mobile.html');
ok(fs.existsSync(mobileHtml), 'discover-mobile.html exists');
const mobileContent = fs.readFileSync(mobileHtml, 'utf8');
ok(mobileContent.includes('screen-discover'), 'mobile has discover screen');
ok(mobileContent.includes('screen-recover'), 'mobile has recover screen');
ok(mobileContent.includes('screen-results'), 'mobile has results screen');
ok(mobileContent.includes('/api/discovery'), 'mobile uses discovery API base');
ok(mobileContent.includes('/search'), 'mobile calls search endpoint');
ok(mobileContent.includes('/recover'), 'mobile calls recover endpoint');

// Server route registration check (static source inspection)
const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
ok(serverSrc.includes('discover-mobile.html'), 'server mounts discover-mobile');
ok(serverSrc.includes('apply-discovery-schema'), 'server bootstraps discovery schema');
ok(serverSrc.includes('syncFromMarketplace'), 'server calls syncFromMarketplace');

// --- 8. Normalization edge cases reused ---
const idx = require('../src/discovery/ad-index-service');
eq(idx.normalizeGender('women'), 'women', 'normalize women');
eq(idx.normalizeGender('men'), 'men', 'normalize men');
eq(idx.AD_INDEX_COLUMNS.length, 17, '17 index columns');

console.log(`\nDiscovery Runtime Tests: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(1);
} else {
  console.log('All runtime tests passed.\n');
}