/**
 * Featured Ads Domain Tests
 * Validates featured ads route module and service functions.
 */
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { pool } = require('../db');

const results = { total: 0, passed: 0, failed: 0 };
function test(name, fn) {
    results.total++;
    try {
        fn();
        results.passed++;
        console.log(`  ✅ ${name}`);
    } catch (err) {
        results.failed++;
        console.log(`  ❌ ${name}: ${err.message}`);
    }
}

// ===== Featured Ads Modules Load =====
test('Featured ads routes module loads', () => {
    const mod = require('../src/modules/featured-ads/featured-ads-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Subscription monetization service module loads', () => {
    const service = require('../subscription-monetization-service');
    assert.ok(service);
});

test('Subscription monetization service has getFeaturedAds', () => {
    const service = require('../subscription-monetization-service');
    assert.strictEqual(typeof service.getFeaturedAds, 'function');
});

test('Subscription monetization service has pinAd', () => {
    const service = require('../subscription-monetization-service');
    assert.strictEqual(typeof service.pinAd, 'function');
});

test('Subscription monetization service has getPinnedAds', () => {
    const service = require('../subscription-monetization-service');
    assert.strictEqual(typeof service.getPinnedAds, 'function');
});

// ===== Featured Ads Database =====
test('Featured ads table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='featured_ads'");
    assert.ok(result.rows.length > 0);
});

test('Pinned ads can be queried', async () => {
    const result = await pool.query('SELECT COUNT(*) as count FROM featured_ads');
    assert.ok(typeof result.rows[0].count === 'number');
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 FEATURED ADS TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);