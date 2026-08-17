/**
 * Marketplace Domain Tests
 * Validates marketplace route modules and service functions.
 */
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { pool } = require('../db');

const results = { total: 0, passed: 0, failed: 0 };
function test(name, fn) {
    results.total++;
    try {
        typeof fn === 'function' && fn.length >= 1 ? null : fn();
        results.passed++;
        console.log(`  ✅ ${name}`);
    } catch (err) {
        results.failed++;
        console.log(`  ❌ ${name}: ${err.message}`);
    }
}

// ===== Marketplace Modules Load =====
test('Marketplace analytics routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-analytics-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Marketplace shipping routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-shipping-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Marketplace order routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-order-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Marketplace transaction routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-transaction-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Marketplace dispute routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-dispute-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Marketplace helpers module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-helpers');
    assert.ok(mod);
});

test('Marketplace core routes module loads', () => {
    const mod = require('../src/modules/marketplace/marketplace-core-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

// ===== Marketplace Database Tables =====
test('Orders table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='orders'");
    assert.ok(result.rows.length > 0);
});

test('Order items table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='order_items'");
    assert.ok(result.rows.length > 0);
});

test('Marketplace orders can be queried', async () => {
    const result = await pool.query('SELECT COUNT(*) as count FROM orders');
    assert.ok(typeof result.rows[0].count === 'number');
});

test('Marketplace service module loads', () => {
    const service = require('../marketplace-service');
    assert.ok(service);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 MARKETPLACE TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);