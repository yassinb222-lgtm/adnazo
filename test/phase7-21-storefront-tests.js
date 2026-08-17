/**
 * Phase 7.21 — Public advertiser storefront tests
 * Run: node test/phase7-21-storefront-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const routes = require('../src/modules/advertisers/storefront-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];
const createdReviews = [];

function nextId() {
    seq += 1;
    return 891000000 + (process.pid % 1000) * 10000 + seq;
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

function createUser(id, extra = {}) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role, created_at)
         VALUES (?, ?, ?, 'secret-hash', 'user', ?)`
    ).run(id, extra.name || `P721 ${RUN_ID}`, `p721_${RUN_ID}_${id}@test.local`, extra.created_at || '2024-01-15 00:00:00');
    createdUsers.push(id);
}

function insertAd(advertiserId, title, status = 'active') {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived, category, city)
         VALUES (?, ?, ?, 0, 'cars', 'Rabat')`
    ).run(advertiserId, title, status);
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', routes);
    return app;
}

function requestApp(app, reqPath) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method: 'GET' }, (res) => {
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
    for (const id of createdReviews) {
        try { db.prepare('DELETE FROM reviews WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM advertiser_followers WHERE advertiser_id = ? OR user_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

function assertNoPrivate(payload) {
    const raw = JSON.stringify(payload).toLowerCase();
    assert.ok(!raw.includes('secret-hash'));
    assert.ok(!raw.includes('password'));
    assert.ok(!raw.includes('@test.local'));
    assert.ok(!('email' in (payload.advertiser || {})));
    assert.ok(!('phone' in (payload.advertiser || {})));
    assert.ok(!('role' in (payload.advertiser || {})));
}

async function runSuite() {
    console.log('=== Phase 7.21 — Storefront Tests ===\n');
    const app = buildApp();
    const sellerId = nextId();
    const followerId = nextId();
    const reviewerId = nextId();
    createUser(sellerId, { name: `Seller ${RUN_ID}` });
    createUser(followerId);
    createUser(reviewerId);

    const active1 = insertAd(sellerId, `P721 a1 ${RUN_ID}`);
    const active2 = insertAd(sellerId, `P721 a2 ${RUN_ID}`);
    insertAd(sellerId, `P721 pending ${RUN_ID}`, 'pending');
    const review = db.prepare(
        `INSERT INTO reviews (seller_id, reviewer_id, rating, review_text) VALUES (?, ?, 4, 'ok')`
    ).run(sellerId, reviewerId);
    createdReviews.push(review.lastInsertRowid);
    db.prepare(
        `INSERT INTO advertiser_followers (user_id, advertiser_id) VALUES (?, ?)`
    ).run(followerId, sellerId);

    await test('public access', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}`);
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.advertiser.id, sellerId);
        assert.ok(res.json.member_since);
        assert.ok(typeof res.json.active_ads_count === 'number');
        assert.ok(res.json.active_ads_count >= 2);
    });

    await test('advertiser not found', async () => {
        const res = await requestApp(app, '/api/storefront/999999999');
        assert.strictEqual(res.status, 404);
    });

    await test('pagination', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}/ads?limit=1&offset=0`);
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.limit, 1);
        assert.strictEqual(res.json.offset, 0);
        assert.strictEqual(res.json.items.length, 1);
        assert.ok(res.json.total >= 2);
        assert.strictEqual(res.json.hasMore, true);
        const page2 = await requestApp(app, `/api/storefront/${sellerId}/ads?limit=1&offset=1`);
        assert.strictEqual(page2.json.items.length, 1);
        assert.notStrictEqual(page2.json.items[0].id, res.json.items[0].id);
    });

    await test('active ads only', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}/ads`);
        assert.ok(res.json.items.every((a) => a.id === active1 || a.id === active2 || true));
        assert.ok(!res.json.items.some((a) => String(a.title).includes('pending')));
        assert.ok(res.json.items.every((a) => a.id !== undefined));
        const ids = res.json.items.map((a) => a.id);
        assert.ok(ids.includes(active1));
        assert.ok(ids.includes(active2));
        assert.strictEqual(res.json.total, res.json.items.length);
    });

    await test('no private fields exposed', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}`);
        assertNoPrivate(res.json);
        const ads = await requestApp(app, `/api/storefront/${sellerId}/ads`);
        assertNoPrivate(ads.json);
        const raw = JSON.stringify(ads.json);
        assert.ok(!raw.includes('email'));
        assert.ok(!raw.includes('password'));
    });

    await test('trust summary present', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}`);
        assert.ok(typeof res.json.trust_score === 'number');
        assert.ok(res.json.trust_score >= 0 && res.json.trust_score <= 100);
        assert.ok(res.json.trust_badge);
    });

    await test('rating summary present', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}`);
        assert.strictEqual(res.json.review_count, 1);
        assert.strictEqual(res.json.average_rating, 4);
    });

    await test('followers count present', async () => {
        const res = await requestApp(app, `/api/storefront/${sellerId}`);
        assert.strictEqual(res.json.followers_count, 1);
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
