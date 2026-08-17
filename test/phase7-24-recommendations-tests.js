/**
 * Phase 7.24 — Non-AI recommendations tests
 * Run: node test/phase7-24-recommendations-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/recommendations/recommendations-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];

function nextId() {
    seq += 1;
    return 894000000 + (process.pid % 1000) * 10000 + seq;
}

function test(name, fn) {
    return Promise.resolve().then(fn).then(() => {
        passed += 1;
        console.log(`  ✓ ${name}`);
    }).catch((err) => {
        failed += 1;
        console.log(`  ✗ ${name}: ${err.message}`);
    });
}

function createUser(id) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(id, `P724 ${RUN_ID}`, `p724_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p724_${RUN_ID}_${id}@test.local`, role: 'user'
        })}`
    };
}

function insertAd(advertiserId, title, extra = {}) {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived, category, city, views)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
        advertiserId,
        title,
        extra.status || 'active',
        extra.archived ? 1 : 0,
        extra.category || 'cars',
        extra.city || 'Rabat',
        extra.views || 0
    );
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', routes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({
                hostname: '127.0.0.1', port, path: reqPath, method, headers
            }, (res) => {
                let data = '';
                res.on('data', (c) => { data += c; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* ignore */ }
                    resolve({ status: res.statusCode, body: data, json });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            req.end();
        });
    });
}

function cleanup() {
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM recently_viewed_ads WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM favorites WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM advertiser_followers WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.24 — Recommendations Tests ===\n');
    const app = buildApp();
    const userId = nextId();
    const sellerA = nextId();
    const sellerB = nextId();
    createUser(userId);
    createUser(sellerA);
    createUser(sellerB);

    const viewed = insertAd(sellerA, `P724 viewed ${RUN_ID}`, { category: 'phones', views: 2 });
    const similarPhone = insertAd(sellerA, `P724 phone2 ${RUN_ID}`, { category: 'phones', views: 5 });
    const followedAd = insertAd(sellerB, `P724 followed ${RUN_ID}`, { category: 'homes', views: 8 });
    const favSeed = insertAd(sellerA, `P724 favseed ${RUN_ID}`, { category: 'cars', views: 1 });
    const favSimilar = insertAd(sellerA, `P724 car2 ${RUN_ID}`, { category: 'cars', views: 9 });
    const deleted = insertAd(sellerA, `P724 deleted ${RUN_ID}`, { status: 'deleted', category: 'phones', views: 99 });
    const blocked = insertAd(sellerA, `P724 blocked ${RUN_ID}`, { status: 'blocked', category: 'phones', views: 99 });
    const archived = insertAd(sellerA, `P724 archived ${RUN_ID}`, { archived: true, category: 'phones', views: 99 });
    const trendingHot = insertAd(sellerA, `P724 hot ${RUN_ID}`, { category: 'misc', views: 500 });

    db.prepare('INSERT INTO recently_viewed_ads (user_id, ad_id) VALUES (?, ?)').run(userId, viewed);
    db.prepare('INSERT INTO favorites (user_id, ad_id) VALUES (?, ?)').run(userId, favSeed);
    db.prepare('INSERT INTO advertiser_followers (user_id, advertiser_id) VALUES (?, ?)').run(userId, sellerB);

    await test('unauth recommendations blocked', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations');
        assert.strictEqual(res.status, 401);
    });

    await test('trending is public', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations/trending');
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(Array.isArray(res.json.items));
        assert.ok(res.json.limit <= 20);
        assert.ok(res.json.items.some((a) => a.id === trendingHot));
    });

    await test('trending excludes inactive deleted blocked archived', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations/trending?limit=20');
        const ids = res.json.items.map((a) => a.id);
        assert.ok(!ids.includes(deleted));
        assert.ok(!ids.includes(blocked));
        assert.ok(!ids.includes(archived));
    });

    await test('similar requires auth', async () => {
        const res = await requestApp(app, 'GET', `/api/recommendations/similar/${viewed}`);
        assert.strictEqual(res.status, 401);
    });

    await test('similar missing ad is 404', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations/similar/999999999', authHeader(userId));
        assert.strictEqual(res.status, 404);
    });

    await test('similar returns same category and excludes self', async () => {
        const res = await requestApp(app, 'GET', `/api/recommendations/similar/${viewed}`, authHeader(userId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(!res.json.items.some((a) => a.id === viewed));
        assert.ok(res.json.items.some((a) => a.id === similarPhone));
        assert.ok(res.json.items.some((a) => a.category === 'phones'));
        assert.ok(!res.json.items.some((a) => a.id === deleted || a.id === blocked));
    });

    await test('followed advertiser recommendations', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations', authHeader(userId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.items.some((a) => a.id === followedAd));
        assert.ok(res.json.sources.followed_advertisers >= 1);
    });

    await test('recently viewed category similarity', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations', authHeader(userId));
        assert.ok(res.json.items.some((a) => a.id === similarPhone));
        assert.ok(!res.json.items.some((a) => a.id === viewed));
    });

    await test('favorite-based similarity', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations', authHeader(userId));
        assert.ok(res.json.items.some((a) => a.id === favSimilar));
        assert.ok(!res.json.items.some((a) => a.id === favSeed));
    });

    await test('pagination and max 20', async () => {
        const res = await requestApp(app, 'GET', '/api/recommendations/trending?limit=100&offset=0');
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.limit, 20);
        assert.ok(res.json.items.length <= 20);
        const page = await requestApp(app, 'GET', '/api/recommendations/trending?limit=1&offset=0');
        assert.strictEqual(page.json.items.length, 1);
        assert.ok('hasMore' in page.json);
    });

    cleanup();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
}

runSuite().catch((err) => {
    cleanup();
    console.error(err);
    process.exit(1);
});
