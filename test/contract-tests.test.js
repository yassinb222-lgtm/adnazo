/**
 * Phase 6 — Contract Tests
 *
 * Locks the current response contracts for low-risk reference routes before
 * any safe module integration. Does NOT modify server.js routing.
 */
const assert = require('assert');
const http = require('http');

const BASE_URL = 'http://localhost:3000';

function get(path) {
    return new Promise((resolve) => {
        http.get(BASE_URL + path, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(data); } catch (e) { /* not json */ }
                resolve({ status: res.statusCode, json });
            });
        }).on('error', (err) => {
            resolve({ status: 0, json: null, error: err.message });
        });
    });
}

const results = [];
function test(name, fn) {
    return Promise.resolve().then(fn)
        .then(() => { results.push({ name, pass: true }); })
        .catch((err) => { results.push({ name, pass: false, error: err.message }); });
}

async function main() {
    // GET /api/stats — Contract A: { ads, brands, products, users }
    await test('GET /api/stats returns 200', async () => {
        const res = await get('/api/stats');
        assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
    });
    await test('GET /api/stats has required fields', async () => {
        const res = await get('/api/stats');
        assert.ok(res.json, 'Response is not JSON');
        assert.ok('ads' in res.json, 'Missing ads');
        assert.ok('brands' in res.json, 'Missing brands');
        assert.ok('products' in res.json, 'Missing products');
        assert.ok('users' in res.json, 'Missing users');
        assert.strictEqual(typeof res.json.ads, 'number', 'ads not a number');
        assert.strictEqual(typeof res.json.brands, 'number', 'brands not a number');
        assert.strictEqual(typeof res.json.products, 'number', 'products not a number');
        assert.strictEqual(typeof res.json.users, 'number', 'users not a number');
        // Contract B fields must NOT be present (dead code removed)
        assert.ok(!('total_ads' in res.json), 'total_ads should not be present');
        assert.ok(!('total_views' in res.json), 'total_views should not be present');
    });

    // GET /api/categories
    await test('GET /api/categories returns 200 + array', async () => {
        const res = await get('/api/categories');
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json), 'categories not an array');
    });
    await test('GET /api/categories/:id returns 404 for missing', async () => {
        const res = await get('/api/categories/999999');
        assert.strictEqual(res.status, 404);
    });

    // GET /api/countries
    await test('GET /api/countries returns 200 + array', async () => {
        const res = await get('/api/countries');
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json), 'countries not an array');
    });
    await test('GET /api/countries/:id returns 404 for missing', async () => {
        const res = await get('/api/countries/999999');
        assert.strictEqual(res.status, 404);
    });

    // GET /api/cities (supports country_id filter)
    await test('GET /api/cities returns 200 + array', async () => {
        const res = await get('/api/cities');
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json), 'cities not an array');
    });
    await test('GET /api/cities/:id returns 404 for missing', async () => {
        const res = await get('/api/cities/999999');
        assert.strictEqual(res.status, 404);
    });

    // GET /api/plans
    await test('GET /api/plans returns 200 + array', async () => {
        const res = await get('/api/plans');
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json), 'plans not an array');
    });

    // Report
    console.log('\n📋 Contract Tests\n');
    let passed = 0;
    for (const r of results) {
        if (r.pass) { passed++; console.log(`  ✅ ${r.name}`); }
        else { console.log(`  ❌ ${r.name} — ${r.error}`); }
    }
    console.log(`\n📊 RESULTS: ${passed}/${results.length} passed`);
    process.exit(passed === results.length ? 0 : 1);
}

main();
