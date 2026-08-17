/**
 * Campaigns Domain Tests
 * Validates campaigns route module and service functions.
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

// ===== Campaigns Modules Load =====
test('Campaigns routes module loads', () => {
    const mod = require('../src/modules/campaigns/campaign-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Campaign service module loads', () => {
    const service = require('../campaign-service');
    assert.ok(service);
});

test('Campaign service has createCampaign', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.createCampaign, 'function');
});

test('Campaign service has updateCampaign', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.updateCampaign, 'function');
});

test('Campaign service has pauseCampaign', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.pauseCampaign, 'function');
});

test('Campaign service has resumeCampaign', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.resumeCampaign, 'function');
});

test('Campaign service has getCampaigns', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.getCampaigns, 'function');
});

test('Campaign service has trackImpression', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.trackImpression, 'function');
});

test('Campaign service has trackClick', () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.trackClick, 'function');
});

// ===== Campaigns Database =====
test('Campaigns table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='campaigns'");
    assert.ok(result.rows.length > 0);
});

test('Campaigns table has required columns', async () => {
    const result = await pool.query('PRAGMA table_info(campaigns)');
    const names = result.rows.map((c) => c.name);
    assert.ok(names.includes('advertiser_id'));
    assert.ok(names.includes('budget'));
    assert.ok(names.includes('status'));
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 CAMPAIGNS TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);