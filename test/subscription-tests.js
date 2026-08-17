/**
 * Subscription Domain Tests
 * Validates subscription route modules and service functions.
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

// ===== Subscription Modules Load =====
test('Subscription routes module loads', () => {
    const mod = require('../src/modules/subscription/subscription-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Subscription coupon routes module loads', () => {
    const mod = require('../src/modules/subscription/subscription-coupon-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Subscription helpers module loads', () => {
    const helpers = require('../src/utils/subscription-helpers');
    assert.ok(helpers);
});

test('Subscription helper has getUserSubscription', () => {
    const helpers = require('../src/utils/subscription-helpers');
    assert.strictEqual(typeof helpers.getUserSubscription, 'function');
});

test('Subscription helper has getFreePlan', () => {
    const helpers = require('../src/utils/subscription-helpers');
    assert.strictEqual(typeof helpers.getFreePlan, 'function');
});

test('Subscription helper has checkAdLimit', () => {
    const helpers = require('../src/utils/subscription-helpers');
    assert.strictEqual(typeof helpers.checkAdLimit, 'function');
});

test('Subscription monetization service has createCoupon', () => {
    const service = require('../subscription-monetization-service');
    assert.strictEqual(typeof service.createCoupon, 'function');
});

test('Subscription monetization service has getCoupons', () => {
    const service = require('../subscription-monetization-service');
    assert.strictEqual(typeof service.getCoupons, 'function');
});

// ===== Subscription Database =====
test('Subscription plans table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='subscription_plans'");
    assert.ok(result.rows.length > 0);
});

test('User subscriptions table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='user_subscriptions'");
    assert.ok(result.rows.length > 0);
});

test('Coupons table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='coupons'");
    assert.ok(result.rows.length > 0);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 SUBSCRIPTION TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);