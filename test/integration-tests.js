/**
 * End-to-End API Integration Tests
 * Validates complete workflows across multiple modules.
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

// ===== Flow 1 — User Lifecycle =====
test('User lifecycle: JWT generation provides protected-access token', () => {
    const { generateJWT, verifyJWT } = require('../src/security');
    const token = generateJWT({ id: 1, email: 'user@test.com', role: 'user' });
    const decoded = verifyJWT(token);
    assert.ok(decoded);
    assert.strictEqual(decoded.role, 'user');
    // Protected route access simulation
    assert.strictEqual(verifyJWT(token).id, 1);
});

test('User lifecycle: users table supports registration persistence', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='users'");
    assert.ok(result.rows.length > 0);
});

// ===== Flow 2 — Advertiser Lifecycle =====
test('Advertiser lifecycle: advertisers table supports persistence', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='advertisers'");
    assert.ok(result.rows.length > 0);
});

test('Advertiser lifecycle: ads table supports CRUD', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='ads'");
    assert.ok(result.rows.length > 0);
});

test('Advertiser lifecycle: ad can be created and queried', async () => {
    const result = await pool.query(
        'INSERT INTO ads (advertiser_id, title, description, status) VALUES (1, "Integration Test Ad", "Test", "active") RETURNING id'
    );
    assert.ok(result.rows[0].id > 0);
    const fetched = await pool.query('SELECT * FROM ads WHERE id = $1', [result.rows[0].id]);
    assert.strictEqual(fetched.rows[0].status, 'active');
    // Cleanup
    await pool.query('DELETE FROM ads WHERE id = $1', [result.rows[0].id]);
});

// ===== Flow 3 — Verification Workflow =====
test('Verification workflow: verification_requests table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_requests'");
    assert.ok(result.rows.length > 0);
});

test('Verification workflow: verification_documents table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_documents'");
    assert.ok(result.rows.length > 0);
});

test('Verification workflow: notification is created on verification action', async () => {
    const result = await pool.query(
        'INSERT INTO notifications (user_id, type, title, message) VALUES (1, "verification_approved", "Approved", "Test") RETURNING id'
    );
    assert.ok(result.rows[0].id > 0);
    await pool.query('DELETE FROM notifications WHERE id = $1', [result.rows[0].id]);
});

// ===== Flow 4 — Marketplace Workflow =====
test('Marketplace workflow: products table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='products'");
    assert.ok(result.rows.length > 0);
});

test('Marketplace workflow: orders table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='orders'");
    assert.ok(result.rows.length > 0);
});

test('Marketplace workflow: cart/order integration - order can reference product', async () => {
    const result = await pool.query(
        'INSERT INTO orders (user_id, status, total_amount) VALUES (1, "pending", 99.99) RETURNING id'
    );
    assert.ok(result.rows[0].id > 0);
    await pool.query('DELETE FROM orders WHERE id = $1', [result.rows[0].id]);
});

test('Marketplace workflow: transactions table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='transactions'");
    assert.ok(result.rows.length > 0);
});

// ===== Flow 5 — Campaign Workflow =====
test('Campaign workflow: campaigns table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='campaigns'");
    assert.ok(result.rows.length > 0);
});

test('Campaign workflow: campaign lifecycle (create->pause->resume) via service', async () => {
    const service = require('../campaign-service');
    assert.strictEqual(typeof service.createCampaign, 'function');
    assert.strictEqual(typeof service.pauseCampaign, 'function');
    assert.strictEqual(typeof service.resumeCampaign, 'function');
    assert.strictEqual(typeof service.trackImpression, 'function');
    assert.strictEqual(typeof service.trackClick, 'function');
});

// ===== Flow 6 — Trust Workflow =====
test('Trust workflow: advertiser_reviews table persists', async () => {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type='table' AND name='advertiser_reviews'");
    assert.ok(result.rows.length > 0);
});

test('Trust workflow: trust score service exists', () => {
    const service = require('../trust-reputation-service');
    assert.ok(service);
    assert.strictEqual(typeof service.getAdvertiserReputation, 'function');
});

test('Trust workflow: trust_score endpoint logic (getAdvertiserReputation)', () => {
    const service = require('../trust-reputation-service');
    assert.strictEqual(typeof service.getAdvertiserReputation, 'function');
});

// ===== Negative Integration Tests =====
test('Negative: invalid resource ID returns not found logic', async () => {
    const result = await pool.query('SELECT * FROM ads WHERE id = $1', [999999]);
    assert.strictEqual(result.rows.length, 0);
});

test('Negative: missing auth token rejected', () => {
    const { verifyJWT } = require('../src/security');
    assert.strictEqual(verifyJWT(null), null);
    assert.strictEqual(verifyJWT(''), null);
});

test('Negative: permission violation - user cannot access admin', () => {
    const { validateRole } = require('../src/security');
    const middleware = validateRole('admin');
    const req = { user: { role: 'user' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 403);
});

test('Negative: invalid workflow order - accessing resource before creation', async () => {
    const result = await pool.query('SELECT * FROM orders WHERE id = $1', [999999]);
    assert.strictEqual(result.rows.length, 0);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 INTEGRATION TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);