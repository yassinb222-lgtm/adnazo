const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseQuery,
  parseNLUQuery,
  extractEntities,
  detectIntent,
  scoreRecovery,
  buildSearchQuery,
  parseDateRange,
  toRecoveryFilters
} = require('../src/discovery/nlu-parser');

// ----- Intent detection -----

test('intent: Arabic recover_ad', () => {
  assert.strictEqual(
    detectIntent('رأيت إعلان سترة سوداء للرجال في الناظور الأسبوع الماضي'),
    'recover_ad'
  );
});

test('intent: French recover_ad', () => {
  assert.strictEqual(
    detectIntent("J'ai vu une publicité veste noire à Nador la semaine dernière"),
    'recover_ad'
  );
});

test('intent: English recover_ad', () => {
  assert.strictEqual(
    detectIntent('I saw a black jacket ad in Nador on Facebook last week'),
    'recover_ad'
  );
});

test('intent: browse_store', () => {
  assert.strictEqual(detectIntent('show me stores in Casablanca'), 'browse_store');
});

test('intent: browse_category', () => {
  assert.strictEqual(detectIntent('browse fashion category'), 'browse_category');
});

test('intent: search_ad default', () => {
  assert.strictEqual(detectIntent('black jacket Nador'), 'search_ad');
});

// ----- Entity extraction: canonical examples -----

test('entities: Arabic full recovery query', () => {
  const e = extractEntities('رأيت إعلان سترة سوداء للرجال في الناظور الأسبوع الماضي');
  assert.strictEqual(e.city, 'Nador');
  assert.strictEqual(e.country, 'Morocco');
  assert.strictEqual(e.category, 'Fashion');
  assert.strictEqual(e.subcategory, 'Jacket');
  assert.strictEqual(e.gender, 'Men');
  assert.strictEqual(e.color, 'black');
  assert.strictEqual(e.date_range, 'last_7_days');
  assert.ok(e.keywords.includes('black'));
  assert.ok(e.keywords.includes('jacket'));
});

test('entities: English full recovery query', () => {
  const e = extractEntities('I saw a black jacket ad in Nador on Facebook last week');
  assert.strictEqual(e.city, 'Nador');
  assert.strictEqual(e.country, 'Morocco');
  assert.strictEqual(e.platform, 'meta');
  assert.strictEqual(e.category, 'Fashion');
  assert.strictEqual(e.date_range, 'last_7_days');
  assert.ok(e.keywords.includes('black'));
  assert.ok(e.keywords.includes('jacket'));
});

test('entities: French full recovery query', () => {
  const e = extractEntities("J'ai vu une publicité veste noire à Nador la semaine dernière");
  assert.strictEqual(e.city, 'Nador');
  assert.strictEqual(e.country, 'Morocco');
  assert.strictEqual(e.subcategory, 'Jacket');
  assert.strictEqual(e.color, 'black');
  assert.strictEqual(e.date_range, 'last_7_days');
  assert.ok(e.keywords.includes('black'));
  assert.ok(e.keywords.includes('jacket'));
});

// ----- parseQuery / parseNLUQuery -----

test('parseQuery returns intent + entities + meilisearch query', () => {
  const r = parseQuery('I saw a black jacket ad in Nador on Facebook last week');
  assert.strictEqual(r.intent, 'recover_ad');
  assert.strictEqual(r.entities.city, 'Nador');
  assert.strictEqual(r.query.q, 'black jacket');
  assert.ok(r.query.filters.some((f) => f.includes('Nador')));
  assert.ok(r.query.filters.some((f) => f.includes('meta')));
});

test('parseNLUQuery is alias for parseQuery', () => {
  const q = 'black jacket Nador';
  assert.deepStrictEqual(parseNLUQuery(q).entities.city, parseQuery(q).entities.city);
});

test('toRecoveryFilters maps NLU to recovery engine shape', () => {
  const nlu = parseQuery('I saw a black jacket ad in Nador on Facebook last week');
  const f = toRecoveryFilters(nlu);
  assert.strictEqual(f.intent, 'recover_ad');
  assert.strictEqual(f.keyword, 'black jacket');
  assert.strictEqual(f.city, 'Nador');
  assert.strictEqual(f.platform, 'meta');
  assert.strictEqual(f.date_range, 'last_7_days');
});

// ----- Date parsing -----

test('parseDateRange: last_7_days', () => {
  const now = Date.parse('2026-08-16T12:00:00Z');
  const r = parseDateRange('last_7_days', now);
  assert.strictEqual(r.key, 'last_7_days');
  assert.strictEqual(r.maxAgeDays, 7);
  assert.ok(r.from);
  assert.ok(r.to);
});

test('parseDateRange: Arabic yesterday maps to last_7_days bounds', () => {
  const e = extractEntities('رأيت إعلان امس');
  assert.strictEqual(e.date_range, 'last_7_days');
});

test('parseDateRange: French hier', () => {
  const e = extractEntities('publicité hier à Nador');
  assert.strictEqual(e.date_range, 'last_7_days');
});

test('parseDateRange: English last month', () => {
  const e = extractEntities('ad from last month in Rabat');
  assert.strictEqual(e.date_range, 'last_30_days');
});

// ----- Recovery scoring -----

test('scoreRecovery returns weighted score and match_reasons', () => {
  const entities = extractEntities('black jacket men Nador Facebook last week');
  const ad = {
    ad_title: 'Black Jacket for Men',
    ad_description: 'Warm winter jacket',
    advertiser_name: 'Fashion Store',
    category: 'Fashion',
    subcategory: 'Jacket',
    city: 'Nador',
    country: 'Morocco',
    source_platform: 'meta',
    gender: 'Men',
    publication_date: new Date().toISOString()
  };
  const { recovery_score, match_reasons } = scoreRecovery(ad, entities);
  assert.ok(recovery_score >= 80, `expected high score, got ${recovery_score}`);
  assert.ok(match_reasons.includes('keyword_match:2/2') || match_reasons.some((r) => r.startsWith('keyword_match')));
  assert.ok(match_reasons.includes('city_match'));
  assert.ok(match_reasons.includes('platform_match'));
});

test('scoreRecovery low score for unrelated ad', () => {
  const entities = extractEntities('black jacket Nador');
  const ad = {
    ad_title: 'Red Dress Sale',
    ad_description: 'Summer dress Paris',
    category: 'Fashion',
    city: 'Paris',
    country: 'France',
    source_platform: 'google',
    publication_date: '2020-01-01'
  };
  const { recovery_score } = scoreRecovery(ad, entities);
  assert.ok(recovery_score < 30, `expected low score, got ${recovery_score}`);
});

// ----- Search query builder -----

test('buildSearchQuery produces Meilisearch-ready object', () => {
  const entities = extractEntities('black jacket men Nador Facebook last week');
  const q = buildSearchQuery(entities);
  assert.strictEqual(q.q, 'black jacket');
  assert.ok(q.filters.includes('city = Nador'));
  assert.ok(q.filters.includes('platform = meta'));
  assert.ok(q.filters.includes('gender = Men'));
  assert.deepStrictEqual(q.sort, ['recovery_score:desc', 'publication_timestamp:desc']);
});

test('buildSearchQuery adds publication_timestamp filter for date_range', () => {
  const entities = { date_range: 'last_7_days', keywords: ['shoes'] };
  const q = buildSearchQuery(entities);
  assert.ok(q.filters.some((f) => f.startsWith('publication_timestamp >=')));
});
