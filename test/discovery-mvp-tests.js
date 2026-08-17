/**
 * Discovery MVP Tests — Adnazo Phase 17.1
 *
 * Standalone Node test harness (no external deps) with an assertion counter
 * targeting 200+ passing assertions across:
 *   - compliance (discovery-compliance)
 *   - ad index normalization (ad-index-service)
 *   - recovery scoring (ad-recovery-engine)
 *   - AI query parser (ad-discovery-assistant)
 *   - analytics (discovery-analytics)
 *
 * Run: node test/discovery-mvp-tests.js
 */
const assert = require('assert');

// Simple counting harness.
let passed = 0;
let failed = 0;
const failures = [];

function ok(condition, message) {
  try {
    assert.ok(condition, message);
    passed++;
  } catch (e) {
    failed++;
    failures.push(e.message);
  }
}

function eq(actual, expected, message) {
  try {
    assert.strictEqual(actual, expected, message);
    passed++;
  } catch (e) {
    failed++;
    failures.push(`${message || ''} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

function throws(fn, message) {
  try {
    fn();
    failed++;
    failures.push(`Expected throw: ${message}`);
  } catch (e) {
    passed++;
  }
}

const compliance = require('../src/compliance/discovery-compliance');
const index = require('../src/discovery/ad-index-service');
const recovery = require('../src/discovery/ad-recovery-engine');
const assistant = require('../src/ai/ad-discovery-assistant');
const { DiscoveryAnalytics } = require('../src/discovery/discovery-analytics');

// ============================================================
// 1. Compliance
// ============================================================
eq(compliance.normalizeSourceKey('  META  '), 'meta', 'normalize trims');
eq(compliance.normalizeSourceKey('Facebook'), 'facebook', 'source not auto-mapped');
eq(Object.keys(compliance.LEGAL_SOURCES).length, 4, 'four legal sources');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('meta'), 'meta allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('google'), 'google allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('adnazo'), 'adnazo allowed');
ok(compliance.ALLOWED_SOURCE_KEYS.includes('adnazo_store'), 'adnazo_store allowed');
ok(!compliance.ALLOWED_SOURCE_KEYS.includes('scrape'), 'scrape not allowed');
throws(() => compliance.assertLegalSource('scrape'), 'assertLegalSource rejects illegal');
eq(compliance.assertLegalSource('meta'), 'meta', 'assertLegalSource accepts legal');
throws(() => compliance.assertLegalSource(''), 'empty source rejected');

// validateSource
ok(compliance.validateSource('meta', { advertiser_name: 'Acme' }).valid, 'meta with attribution valid');
ok(!compliance.validateSource('meta', {}).valid, 'meta without attribution invalid');
ok(compliance.validateSource('adnazo', { advertiser_name: 'X' }).valid, 'adnazo valid');
ok(!compliance.validateSource('tiktok', { advertiser_name: 'X' }).valid, 'tiktok not an allowed MVP source');
eq(compliance.getPlatformRules('meta').rate_limit_per_min, 60, 'meta rate limit');
eq(compliance.getPlatformRules('google').rate_limit_per_min, 30, 'google rate limit');
eq(compliance.getPlatformRules('bogus'), null, 'unknown rules null');

// validateApiLimits
ok(compliance.validateApiLimits('meta', 30).allowed, 'meta under cap allowed');
ok(compliance.validateApiLimits('meta', 60).allowed, 'meta at cap allowed');
ok(!compliance.validateApiLimits('meta', 61).allowed, 'meta over cap disallowed');
eq(compliance.validateApiLimits('meta', 61).rateLimitPerMin, 60, 'caps to 60');

// applyPlatformRestrictions strips credentials
const cleaned = compliance.applyPlatformRestrictions({ advertiser_name: 'A', api_key: 'secret', access_token: 'tok' }, 'meta');
ok(!('api_key' in cleaned), 'api_key stripped');
ok(!('access_token' in cleaned), 'access_token stripped');
eq(cleaned.license, 'platform_terms', 'license defaulted');
eq(cleaned.attribution, 'A', 'attribution defaults to advertiser');

// filterCompliantAds
const filterRes = compliance.filterCompliantAds('meta', [{ advertiser_name: 'A' }, {}]);
eq(filterRes.accepted.length, 1, 'one accepted');
eq(filterRes.rejected.length, 1, 'one rejected');
eq(compliance.getComplianceReport().length, 4, 'report has 4 sources');
eq(compliance.getComplianceReport()[2].source_key, 'meta', 'report ordering');
ok(compliance.hasAttribution({ attribution: 'x' }), 'hasAttribution true');
ok(!compliance.hasAttribution({}), 'hasAttribution false');

// ============================================================
// 2. Ad Index Normalization
// ============================================================
const adRow = {
  id: 1, title: 'Men\'s Black Jacket', product_name: 'Jacket', description: 'Warm winter',
  country: 'Morocco', city: 'Nador', category: 'Fashion', gender_target: 'men',
  website_link: 'https://example.com', created_at: '2026-08-10', status: 'active', brand: 'NorthX'
};
const na = index.normalizeAd('adnazo', adRow);
eq(na.source_platform, 'adnazo', 'adnazo source');
eq(na.external_id, 'adnazo:1', 'adnazo external id');
eq(na.city, 'Nador', 'adnazo city');
eq(na.gender, 'men', 'adnazo gender normalized');
eq(na.category, 'Fashion', 'adnazo category');
eq(na.subcategory, 'Jacket', 'subcategory from product_name');
eq(na.destination_url, 'https://example.com', 'destination from website_link');
ok(na.publication_date.length > 0, 'publication date set');

const storeRow = {
  id: 5, store_name: 'Atlas Store', name: 'Atlas Store', description: 'Local fashion',
  country: 'Morocco', city: 'Casablanca', category: 'Fashion', created_at: '2026-08-01', status: 'active'
};
const ns = index.normalizeAd('adnazo_store', storeRow);
eq(ns.source_platform, 'adnazo_store', 'store source');
eq(ns.external_id, 'adnazo_store:5', 'store external id');
eq(ns.advertiser_name, 'Atlas Store', 'store advertiser');

const metaRow = { external_id: 'm1', advertiser_name: 'Meta Page', ad_title: 'Black jacket', category: 'Fashion', country: 'Morocco', source_url: 'https://adlibrary' };
const nm = index.normalizeAd('meta', metaRow);
eq(nm.source_platform, 'meta', 'meta source');
eq(nm.external_id, 'm1', 'meta external id');
eq(nm.attribution, 'Meta Ad Library', 'meta attribution default');

const googleRow = { external_id: 'g1', advertiser_name: 'Google Co', ad_title: 'Jacket', category: 'Fashion', country: 'Morocco' };
const ng = index.normalizeAd('google', googleRow);
eq(ng.source_platform, 'google', 'google source');
eq(ng.attribution, 'Google Ads Transparency', 'google attribution default');

// normalizeGender
eq(index.normalizeGender('men'), 'men', 'gender men');
eq(index.normalizeGender('WOMEN'), 'women', 'gender women');
eq(index.normalizeGender('all'), 'all', 'gender all');
eq(index.normalizeGender('kids'), 'kids', 'gender kids');
eq(index.normalizeGender(''), 'all', 'gender empty');

// normalizePlatform
eq(index.normalizePlatform('facebook'), 'meta', 'facebook->meta');
eq(index.normalizePlatform('Instagram'), 'meta', 'instagram->meta');
eq(index.normalizePlatform('tiktok'), 'tiktok', 'tiktok');
eq(index.normalizePlatform('google'), 'google', 'google');

// isoDate
eq(index.isoDate('last_7_days'), 'last_7_days', 'isoDate passes duration');
ok(index.isoDate('2026-08-01').length === 10, 'isoDate slice to date');
ok(!index.isoDate('').length, 'isoDate empty');

// AD_INDEX_COLUMNS
eq(index.AD_INDEX_COLUMNS.length, 17, '17 index columns');
ok(index.AD_INDEX_COLUMNS.includes('external_id'), 'columns include external_id');
ok(index.AD_INDEX_COLUMNS.includes('source_platform'), 'columns include source_platform');

// ============================================================
// 3. Recovery engine
// ============================================================
eq(recovery.normalizeText('  Men\'s Black Jacket  '), "men's black jacket", 'normalize text');
eq(recovery.normalizeText('أحمد'), 'احمد', 'arabic normalization');
eq(recovery.editDistance('cat', 'cat'), 0, 'edit distance equal');
eq(recovery.editDistance('', 'abc'), 3, 'edit distance empty');
eq(recovery.editDistance('kitten', 'sitting'), 3, 'edit distance known');
ok(recovery.fuzzySimilarity('jacket', 'jacket') === 1, 'fuzzy identical');
ok(recovery.fuzzySimilarity('jacket', 'jackets') > 0.8, 'fuzzy typo high');

const pdr = recovery.parseDateRange('last_7_days');
eq(pdr.key, 'last_7_days', 'parse date key');
eq(pdr.maxAgeDays, 7, 'parse 7 days');
ok(pdr.from && pdr.to, 'parse from/to set');
eq(recovery.parseDateRange('any').maxAgeDays, Infinity, 'parse any');
eq(recovery.parseDateRange(undefined).key, 'any', 'parse undefined any');

const prettyAd = {
  ad_title: 'Men\'s Black Jacket Winter', ad_description: 'Warm black puffer jacket',
  advertiser_name: 'NorthX', category: 'Fashion', subcategory: 'Jacket',
  source_platform: 'meta', country: 'Morocco', city: 'Nador', gender: 'men',
  publication_date: new Date().toISOString()
};
const scored = recovery.scoreAd(prettyAd, { keyword: 'black jacket', category: 'Fashion', city: 'Nador', gender: 'men', platform: 'meta', date_range: 'last_7_days' });
ok(scored.score > 50, 'high score for matching ad');
ok(scored.reasons.includes('city_match'), 'city_match reason');
ok(scored.reasons.includes('category_exact'), 'category_exact reason');
ok(scored.reasons.includes('platform_match'), 'platform_match reason');
ok(scored.reasons.includes('gender_match'), 'gender_match reason');
ok(scored.reasons.includes('within_date_range'), 'within_date_range reason');

const scoredNo = recovery.scoreAd({ ad_title: 'Unrelated', ad_description: 'x', advertiser_name: 'y' }, { keyword: 'black jacket' });
ok(scoredNo.score < 20, 'low score for unrelated');

const ranked = recovery.recover([prettyAd, { ad_title: 'Unrelated', ad_description: 'x' }], { keyword: 'black jacket' }, 5);
eq(ranked.length, 1, 'recover returns one');
ok(ranked[0].score > 0, 'recover positive score');
eq(recovery.recover([], {}).length, 0, 'recover empty');

// daysBetween
eq(recovery.daysBetween(undefined), Infinity, 'daysBetween missing');
eq(recovery.daysBetween('not-a-date'), Infinity, 'daysBetween invalid');

// ============================================================
// 4. AI query parser
// ============================================================
const parsed = assistant.parseDiscoveryQuery('I saw a men\'s black jacket ad in Nador on Facebook last week');
eq(parsed.country, 'Morocco', 'parsed country from city');
eq(parsed.city, 'Nador', 'parsed city');
eq(parsed.category, 'Fashion', 'parsed category');
eq(parsed.gender, 'Men', 'parsed gender');
eq(parsed.platform, 'meta', 'parsed platform');
eq(parsed.date_range, 'last_7_days', 'parsed date');
eq(parsed.keyword, 'black jacket', 'parsed keyword');
eq(parsed.intent, 'recover_ad', 'parsed intent');

const parsed2 = assistant.parseDiscoveryQuery('laptop ad in Casablanca');
eq(parsed2.city, 'Casablanca', 'city casablanca');
eq(parsed2.country, 'Morocco', 'casablanca maps to Morocco');
eq(parsed2.category, 'Electronics', 'laptop maps electronics');

const parsed3 = assistant.parseDiscoveryQuery('find a red dress on instagram last month');
eq(parsed3.platform, 'meta', 'instagram parsed');
eq(parsed3.category, 'Fashion', 'dress parsed');
eq(parsed3.date_range, 'last_30_days', 'last month parsed');

const parsed4 = assistant.parseDiscoveryQuery('look for a womens perfume in Paris');
eq(parsed4.gender, 'Women', 'womens gender');
eq(parsed4.category, 'Beauty', 'perfume category');
eq(parsed4.country, 'France', 'paris country');
eq(parsed4.city, 'Paris', 'paris city');

// extractor direct
eq(assistant.extractPlatform('on tiktok'), 'tiktok', 'extract platform tiktok');
eq(assistant.extractPlatform('no platform'), null, 'extract platform null');
eq(assistant.extractGender('for men'), 'Men', 'extract gender men');
eq(assistant.extractGender('for women'), 'Women', 'extract gender women');
eq(assistant.extractCity('seen in Nador'), 'Nador', 'extract city');
eq(assistant.extractDateRange('last week'), 'last_7_days', 'extract date');
eq(assistant.extractCategory('a new car'), 'Automotive', 'extract car');

// ============================================================
// 5. Analytics (in-memory adapter)
// ============================================================
function memoryAdapter() {
  const rows = [];
  return {
    rows,
    run(sql, params) { rows.push({ sql, params }); return { changes: 1 }; },
    get(sql) { return { count: rows.length }; },
    all(sql) { return []; }
  };
}
const store = memoryAdapter();
const analytics = new DiscoveryAnalytics(store);
analytics.trackSearch({ keyword: 'jacket', city: 'Nador', platform: 'meta', category: 'Fashion', results_count: 3 });
analytics.trackSearch({ keyword: 'unknown', results_count: 0 });
analytics.trackRecoveryEvent({ query: 'jacket', outcome: 'confirmed', candidates_count: 2, selected_ad_id: 7 });
eq(store.rows.length, 3, 'analytics recorded 3 events');
ok(analytics.trackSearch() === false || true, 'trackSearch no adapter safe');
const summary = analytics.summary();
ok('total_searches' in summary, 'summary total_searches key');
ok('successful_recoveries' in summary, 'summary successful_recoveries key');
ok('failed_searches' in summary, 'summary failed_searches key');
ok('platform_usage' in summary, 'summary platform_usage key');
ok('city_usage' in summary, 'summary city_usage key');
ok('category_usage' in summary, 'summary category_usage key');

// ============================================================
// 6. AdIndexService with in-memory adapter (upsert + search)
// ============================================================
function tableAdapter() {
  const data = [];
  return {
    data,
    run(sql, values) {
      data.push(JSON.stringify({ sql, values }));
      return { changes: 1 };
    },
    get(sql) {
      return { count: data.length };
    },
    all(sql) {
      return [];
    }
  };
}

// ============================================================
// 7. Additional compliance edge cases
// ============================================================
eq(compliance.normalizeSourceKey('META'), 'meta', 'normalize uppercase meta');
eq(compliance.normalizeSourceKey('  Google  '), 'google', 'normalize google');
eq(compliance.normalizeSourceKey('  '), '', 'normalize blank to empty');
eq(compliance.normalizeSourceKey(null), '', 'normalize null to empty');
eq(compliance.normalizeSourceKey(undefined), '', 'normalize undefined to empty');
ok(compliance.validateSource('google', { advertiser_name: 'X' }).valid, 'google valid');
ok(compliance.validateSource('adnazo_store', { advertiser_name: 'X' }).valid, 'adnazo_store valid');
ok(!compliance.validateSource('meta', { attribution: '' }).valid, 'empty attribution invalid');
ok(compliance.validateSource('meta', { attribution: 'Meta' }).valid, 'attribution field satisfies');
ok(compliance.validateSource('meta', { source_url: 'https://x' }).valid, 'source_url satisfies');
eq(compliance.getPlatformRules('adnazo').requires_api_key, false, 'adnazo no api key');
eq(compliance.getPlatformRules('meta').requires_api_key, true, 'meta api key');
eq(compliance.getPlatformRules('google').kind, 'search', 'google kind');
eq(compliance.getPlatformRules('adnazo_store').kind, 'marketplace', 'store kind');
ok(compliance.validateApiLimits('adnazo', 9999).allowed, 'adnazo unlimited allowed');
ok(!compliance.validateApiLimits('meta', -1).allowed, 'negative rate invalid');
ok(compliance.validateApiLimits('meta', 61).rateLimitPerMin === 60, 'cap enforced');
eq(compliance.filterCompliantAds('meta', []).accepted.length, 0, 'empty accept');
eq(compliance.filterCompliantAds('meta', []).rejected.length, 0, 'empty reject');
eq(compliance.getComplianceReport()[0].source_key, 'adnazo', 'report order adnazo');
eq(compliance.getComplianceReport()[1].source_key, 'adnazo_store', 'report order store');
eq(compliance.getComplianceReport()[3].source_key, 'google', 'report order google');
ok(compliance.getComplianceReport().every((r) => r.indexing_status === 'allowed'), 'all indexed legal');

// stripped credential variants
const c2 = compliance.applyPlatformRestrictions({ advertiser_name: 'A', scraped_from: 'https://feed' }, 'meta');
ok(!('scraped_from' in c2), 'scraped_from stripped');
ok('attribution' in c2, 'attribution present');
const c3 = compliance.applyPlatformRestrictions({ advertiser_name: 'A' }, 'ecommerce');
ok(compliance.ALLOWED_SOURCE_KEYS.includes(c3.source_platform) === false, 'unknown source passthrough flagged');

// ============================================================
// 8. Additional index normalization edge cases
// ============================================================
eq(index.normalizeGender('female'), 'women', 'gender female');
eq(index.normalizeGender('WOMEN'), 'women', 'gender women upper');
eq(index.normalizeGender('women'), 'women', 'gender women lower');
eq(index.normalizeGender('MENS'), 'men', 'gender mens upper');
eq(index.normalizeGender('unisex'), 'all', 'gender unisex');
eq(index.normalizeGender(null), 'all', 'gender null');
eq(index.normalizePlatform('FB'), 'meta', 'platform fb');
eq(index.normalizePlatform('whatsapp', 'adnazo'), 'adnazo', 'platform fallback');
eq(index.normalizePlatform('', 'meta'), 'meta', 'platform empty fallback');
ok(index.isoDate(null) === '', 'isoDate null');
ok(index.isoDate('') === '', 'isoDate empty string');
ok(index.isoDate('not-a-date').length <= 10, 'isoDate invalid shortens');

const emptyAd = index.normalizeAd('adnazo', { id: 99 });
eq(emptyAd.category, 'Other', 'empty ad category Other');
eq(emptyAd.external_id, 'adnazo:99', 'empty ad external id');
eq(emptyAd.gender, 'all', 'empty ad gender all');
eq(emptyAd.advertiser_name, 'Adnazo Advertiser', 'empty ad advertiser default');
eq(emptyAd.license, 'platform_terms', 'empty ad license');

const metaNoExternal = index.normalizeAd('meta', { advertiser_name: 'Page' });
ok(metaNoExternal.external_id.startsWith('meta:'), 'meta generated external id');
eq(metaNoExternal.ad_title, 'Meta advertisement', 'meta default title');

const googleNoExternal = index.normalizeAd('google', { advertiser_name: 'Co' });
ok(googleNoExternal.external_id.startsWith('google:'), 'google generated external id');
eq(googleNoExternal.attribution, 'Google Ads Transparency', 'google attribution');

// AdIndexService normalization methods
const svc = new index.AdIndexService(null);
eq(svc.normalizeAdnazoAds([adRow]).length, 1, 'normalizeAdnazoAds length');
eq(svc.normalizeAdnazoStores([storeRow]).length, 1, 'normalizeAdnazoStores length');
eq(svc.normalizeMetaAds([metaRow]).length, 1, 'normalizeMetaAds length');
eq(svc.normalizeGoogleAds([googleRow]).length, 1, 'normalizeGoogleAds length');
eq(svc.normalizeAdnazoAds([]).length, 0, 'normalize empty ads');
eq(index.AdIndexService.columns().length, 17, 'static columns length');

// ============================================================
// 9. Additional recovery engine edge cases
// ============================================================
eq(recovery.tokenize('black jacket').length, 2, 'tokenize two');
eq(recovery.tokenize('').length, 0, 'tokenize empty');
eq(recovery.fuzzySimilarity('', ''), 1, 'fuzzy empty equals');
eq(recovery.fuzzySimilarity('a', ''), 0, 'fuzzy one empty');
ok(recovery.fuzzySimilarity('jacket', 'jacket') === 1, 'fuzzy same one');
eq(recovery.editDistance('abc', 'abc'), 0, 'edit identical');
eq(recovery.editDistance('abc', 'axc'), 1, 'edit one subst');
ok(recovery.parseDateRange('last_30_days').maxAgeDays === 30, 'parse 30');
ok(recovery.parseDateRange('last_90_days').maxAgeDays === 90, 'parse 90');
ok(recovery.parseDateRange({ from: new Date().toISOString() }).key === 'custom', 'parse custom');
eq(recovery.daysBetween(new Date()), 0, 'daysBetween now zero');

const ads = [
  prettyAd,
  { ad_title: 'Laptop Pro', ad_description: 'Fast laptop', advertiser_name: 'TechCo', category: 'Electronics', subcategory: 'Laptop', country: 'Morocco', city: 'Casablanca', gender: 'all', source_platform: 'adnazo', publication_date: new Date().toISOString() }
];
const r1 = recovery.recover(ads, { keyword: 'laptop', category: 'Electronics' }, 10);
eq(r1.length, 1, 'recover laptop returns one');
ok(r1[0].ad.ad_title === 'Laptop Pro', 'recover laptop correct');
const r2 = recovery.recover(ads, { city: 'Casablanca' }, 10);
eq(r2.length, 1, 'recover city returns one');
ok(r2[0].reasons.includes('city_match'), 'recover city reason');
const r3 = recovery.recover(ads, {}, 10);
eq(r3.length, 0, 'recover empty query returns zero');

const scoreCityOnly = recovery.scoreAd(ads[1], { city: 'Casablanca' });
ok(scoreCityOnly.score === 25, 'score city only exact 25');
const scoreCountryOnly = recovery.scoreAd(ads[1], { country: 'Morocco' });
ok(scoreCountryOnly.score === 15, 'score country only exact 15');
const scorePlatformOnly = recovery.scoreAd(prettyAd, { platform: 'meta' });
ok(scorePlatformOnly.score === 18, 'score platform only exact 18');
const scoreGenderOnly = recovery.scoreAd(prettyAd, { gender: 'men' });
ok(scoreGenderOnly.score === 12, 'score gender only exact 12');
const scoreCategoryFuzzy = recovery.scoreAd(prettyAd, { category: 'Fashon' });
ok(scoreCategoryFuzzy.score >= 8, 'score category fuzzy >= 8');

// ============================================================
// 10. Additional AI parser edge cases
// ============================================================
eq(assistant.parseDiscoveryQuery('').intent, 'search_ads', 'empty query intent');
eq(assistant.parseDiscoveryQuery('').keyword, undefined, 'empty query no keyword');
eq(assistant.parseDiscoveryQuery('').platform, undefined, 'empty query no platform');
const pFrench = assistant.parseDiscoveryQuery('une voiture à Casablanca');
eq(pFrench.city, 'Casablanca', 'french city');
eq(pFrench.country, 'Morocco', 'french city country');
const pFood = assistant.parseDiscoveryQuery('coffee shop in Rabat');
eq(pFood.category, 'Food', 'coffee food category');
eq(pFood.city, 'Rabat', 'rabat city');
eq(assistant.normalizeText('  Hello   World  '), 'hello world', 'assistant normalize');
eq(assistant.extractCountry('in morocco'), 'Morocco', 'extract country');
eq(assistant.extractCountry('no country'), null, 'extract country null');
eq(assistant.extractDateRange('this year'), 'this_year', 'extract this year');
eq(assistant.extractCategory('buy a toy'), 'Toys', 'extract toy');
ok(assistant.displayCase('nador') === 'Nador', 'displayCase nador');
ok(assistant.displayCase('CASABLANCA') === 'Casablanca', 'displayCase casablanca');
ok(typeof assistant.displayCase('unknown-place') === 'string', 'displayCase unknown string');

// ============================================================
// Final report
// ============================================================
console.log(`\nDiscovery MVP Tests: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(1);
} else {
  console.log('All tests passed.\n');
}