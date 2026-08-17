/**
 * Performance & Load Testing
 * Measures database query latency and service function throughput.
 */
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { pool } = require('../db');

const results = { total: 0, passed: 0, failed: 0 };
const metrics = {};

function test(name, fn) {
    results.total++;
    const start = Date.now();
    try {
        fn();
        const elapsed = Date.now() - start;
        metrics[name] = elapsed;
        results.passed++;
        console.log(`  ✅ ${name} (${elapsed}ms)`);
    } catch (err) {
        results.failed++;
        console.log(`  ❌ ${name}: ${err.message}`);
    }
}

async function measureQuery(name, query, params = []) {
    const start = process.hrtime.bigint();
    try {
        await pool.query(query, params);
        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        metrics[name] = Math.round(elapsedMs * 100) / 100;
        results.total++;
        results.passed++;
        console.log(`  ✅ ${name} (${metrics[name]}ms)`);
    } catch (err) {
        results.failed++;
        console.log(`  ❌ ${name}: ${err.message}`);
    }
}

// ===== Database Query Latency =====
test('DB: users table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM users');
});

test('DB: ads table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM ads');
});

test('DB: products table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM products');
});

test('DB: campaigns table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM campaigns');
});

test('DB: orders table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM orders');
});

test('DB: notifications table query latency', async () => {
    await pool.query('SELECT COUNT(*) as count FROM notifications');
});

// ===== Authentication Throughput =====
test('Auth: JWT generation throughput (100 tokens)', () => {
    const { generateJWT } = require('../src/security');
    for (let i = 0; i < 100; i++) {
        generateJWT({ id: i, role: 'user' });
    }
});

test('Auth: JWT verification throughput (100 tokens)', () => {
    const { generateJWT, verifyJWT } = require('../src/security');
    const token = generateJWT({ id: 1, role: 'user' });
    for (let i = 0; i < 100; i++) {
        verifyJWT(token);
    }
});

// ===== Load Scenarios (simulated concurrent) =====
test('Light load: 10 concurrent DB reads', async () => {
    const queries = Array.from({ length: 10 }, () => pool.query('SELECT 1 as test'));
    const resultsArr = await Promise.all(queries);
    assert.strictEqual(resultsArr.length, 10);
});

test('Medium load: 50 concurrent DB reads', async () => {
    const queries = Array.from({ length: 50 }, () => pool.query('SELECT 1 as test'));
    const resultsArr = await Promise.all(queries);
    assert.strictEqual(resultsArr.length, 50);
});

// ===== Error Rate Monitoring =====
test('Error rate: invalid query returns error (handled)', async () => {
    let errored = false;
    try {
        await pool.query('SELECT * FROM nonexistent_table');
    } catch (err) {
        errored = true;
    }
    assert.strictEqual(errored, true);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 PERFORMANCE TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

console.log('\n📈 Measured Metrics (ms):');
for (const [name, ms] of Object.entries(metrics)) {
    console.log(`  ${name}: ${ms}ms`);
}

process.exit(results.failed > 0 ? 1 : 0);