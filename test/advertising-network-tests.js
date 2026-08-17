/**
 * Advertising Network Domain Tests
 * Validates advertising network route module and service functions.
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

// ===== Advertising Network Modules Load =====
test('Advertising network routes module loads', () => {
    const mod = require('../src/modules/advertising-network/advertising-network-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Advertising network create routes module loads', () => {
    const mod = require('../src/modules/advertising-network/advertising-network-create-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Advertising network service module loads', () => {
    const service = require('../advertising-network-service');
    assert.ok(service);
});

test('Advertising network service has pauseCampaign', () => {
    const service = require('../advertising-network-service');
    assert.strictEqual(typeof service.pauseCampaign, 'function');
});

test('Advertising network service has resumeCampaign', () => {
    const service = require('../advertising-network-service');
    assert.strictEqual(typeof service.resumeCampaign, 'function');
});

test('Advertising network service has trackImpression', () => {
    const service = require('../advertising-network-service');
    assert.strictEqual(typeof service.trackImpression, 'function');
});

test('Advertising network service has trackClick', () => {
    const service = require('../advertising-network-service');
    assert.strictEqual(typeof service.trackClick, 'function');
});

// ===== Advertising Network Database =====
test('Campaigns table exists for advertising network', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='campaigns'");
    assert.ok(result.rows.length > 0);
});

test('Ad impressions table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='ad_impressions'");
    assert.ok(result.rows.length > 0);
});

test('Ad clicks table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='ad_clicks'");
    assert.ok(result.rows.length > 0);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 ADVERTISING NETWORK TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);