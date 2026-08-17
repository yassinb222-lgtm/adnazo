/**
 * Verification Domain Tests
 * Validates verification route modules and service functions.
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

// ===== Verification Modules Load =====
test('Verification routes module loads', () => {
    const mod = require('../src/modules/verification/verification-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification admin routes module loads', () => {
    const mod = require('../src/modules/verification/verification-admin-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification document routes module loads', () => {
    const mod = require('../src/modules/verification/verification-document-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification notification routes module loads', () => {
    const mod = require('../src/modules/verification/verification-notification-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification helpers module loads', () => {
    const mod = require('../src/modules/verification/verification-helpers');
    assert.ok(mod);
    assert.strictEqual(typeof mod.createVerificationNotification, 'function');
});

test('Verification gen2 routes module loads', () => {
    const mod = require('../src/modules/verification/verification-gen2-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification gen3 routes module loads', () => {
    const mod = require('../src/modules/verification/verification-gen3-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification legacy routes module loads', () => {
    const mod = require('../src/modules/verification/verification-legacy-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

test('Verification notifications module loads', () => {
    const mod = require('../src/modules/verification/verification-notifications');
    assert.ok(mod);
});

// ===== Verification Database Tables =====
test('Verification requests table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_requests'");
    assert.ok(result.rows.length > 0);
});

test('Verification types table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_types'");
    assert.ok(result.rows.length > 0);
});

test('Verification documents table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_documents'");
    assert.ok(result.rows.length > 0);
});

test('Advertiser verification table exists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='advertiser_verifications'");
    assert.ok(result.rows.length > 0);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 VERIFICATION TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);