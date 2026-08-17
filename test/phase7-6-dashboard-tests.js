/**
 * Phase 7.6 — Advertiser dashboard core tests
 * Run: node test/phase7-6-dashboard-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
require('../src/modules/ads/ad-analytics');
const dashboardCoreRoutes = require('../src/modules/dashboard/dashboard-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];

function nextUserId() {
    userSeq += 1;
    return 876000000 + (process.pid % 1000) * 10000 + userSeq;
}

function test(name, fn) {
    return Promise.resolve()
        .then(() => fn())
        .then(() => {
            passed += 1;
            console.log(`  ✓ ${name}`);
        })
        .catch((err) => {
            failed += 1;
            console.log(`  ✗ ${name}: ${err.message}`);
        });
}

function createUser(userId, role = 'user') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `P76 ${RUN_ID}`, `p76_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p76_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function insertAd(advertiserId, title, status, createdAt) {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived, created_at)
         VALUES (?, ?, ?, 0, ?)`
    ).run(advertiserId, title, status, createdAt);
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function setAnalytics(adId, viewCount, favoriteCount) {
    db.prepare(
        `INSERT INTO ad_analytics (ad_id, view_count, favorite_count, updated_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(ad_id) DO UPDATE SET
            view_count = excluded.view_count,
            favorite_count = excluded.favorite_count,
            updated_at = CURRENT_TIMESTAMP`
    ).run(adId, viewCount, favoriteCount);
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', dashboardCoreRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const payload = body != null ? JSON.stringify(body) : null;
            const reqHeaders = { ...headers };
            if (payload) {
                reqHeaders['Content-Type'] = 'application/json';
                reqHeaders['Content-Length'] = Buffer.byteLength(payload);
            }
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: reqHeaders
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* plain */ }
                    resolve({ status: res.statusCode, body: data, json });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function cleanup() {
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ad_analytics WHERE ad_id = ?').run(adId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM ads WHERE advertiser_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.6 — Advertiser Dashboard Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    const adminId = nextUserId();
    createUser(ownerId);
    createUser(otherId);
    createUser(adminId, 'admin');

    const oldAd = insertAd(ownerId, `Old ${RUN_ID}`, 'active', '2026-01-01 10:00:00');
    const newAd = insertAd(ownerId, `New ${RUN_ID}`, 'pending_review', '2026-03-01 10:00:00');
    const soldAd = insertAd(ownerId, `Sold ${RUN_ID}`, 'sold', '2026-02-01 10:00:00');
    const otherAd = insertAd(otherId, `Other ${RUN_ID}`, 'active', '2026-04-01 10:00:00');
    setAnalytics(oldAd, 100, 10);
    setAnalytics(newAd, 50, 5);
    setAnalytics(soldAd, 20, 2);
    setAnalytics(otherAd, 999, 99);

    await test('unauthenticated dashboard is blocked', async () => {
        const overview = await requestApp(app, 'GET', '/api/dashboard/overview');
        const ads = await requestApp(app, 'GET', '/api/dashboard/ads');
        assert.strictEqual(overview.status, 401);
        assert.strictEqual(ads.status, 401);
    });

    await test('overview returns only current user totals', async () => {
        const res = await requestApp(app, 'GET', '/api/dashboard/overview', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.total_ads, 3);
        assert.strictEqual(res.json.active_ads, 1);
        assert.strictEqual(res.json.pending_ads, 1);
        assert.strictEqual(res.json.sold_ads, 1);
        assert.strictEqual(res.json.total_views, 170);
        assert.strictEqual(res.json.total_favorites, 17);
    });

    await test('ads list returns only owned ads', async () => {
        const res = await requestApp(app, 'GET', '/api/dashboard/ads', authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.total, 3);
        assert.ok(res.json.ads.every((ad) => [oldAd, newAd, soldAd].includes(ad.id)));
        assert.ok(!res.json.ads.some((ad) => ad.id === otherAd));
    });

    await test('pagination works', async () => {
        const page1 = await requestApp(app, 'GET', '/api/dashboard/ads?limit=2&offset=0', authHeader(ownerId));
        const page2 = await requestApp(app, 'GET', '/api/dashboard/ads?limit=2&offset=2', authHeader(ownerId));
        assert.strictEqual(page1.json.ads.length, 2);
        assert.strictEqual(page1.json.limit, 2);
        assert.strictEqual(page1.json.total, 3);
        assert.strictEqual(page2.json.ads.length, 1);
        assert.strictEqual(page2.json.offset, 2);
    });

    await test('totals match analytics table', async () => {
        const res = await requestApp(app, 'GET', '/api/dashboard/overview', authHeader(ownerId));
        const sum = db.prepare(
            `SELECT COALESCE(SUM(view_count),0) AS v, COALESCE(SUM(favorite_count),0) AS f
             FROM ad_analytics
             WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id = ?)`
        ).get(ownerId);
        assert.strictEqual(res.json.total_views, Number(sum.v));
        assert.strictEqual(res.json.total_favorites, Number(sum.f));
        const list = await requestApp(app, 'GET', '/api/dashboard/ads', authHeader(ownerId));
        const listedOld = list.json.ads.find((ad) => ad.id === oldAd);
        assert.strictEqual(listedOld.view_count, 100);
        assert.strictEqual(listedOld.favorite_count, 10);
    });

    await test('admin override works', async () => {
        const owner = await requestApp(app, 'GET', '/api/dashboard/overview', authHeader(ownerId));
        const res = await requestApp(app, 'GET', '/api/dashboard/overview', authHeader(adminId, 'admin'));
        assert.ok(res.status === 200, res.body);
        assert.ok(res.json.total_ads > owner.json.total_ads);
        assert.ok(res.json.total_views > owner.json.total_views);
        const list = await requestApp(app, 'GET', '/api/dashboard/ads?limit=100', authHeader(adminId, 'admin'));
        assert.ok(list.json.total > 3);
        assert.ok(list.json.ads.length >= 1);
    });

    await test('dashboard ignores other users ads', async () => {
        const res = await requestApp(app, 'GET', '/api/dashboard/overview', authHeader(otherId));
        assert.strictEqual(res.json.total_ads, 1);
        assert.strictEqual(res.json.total_views, 999);
        assert.strictEqual(res.json.total_favorites, 99);
        const list = await requestApp(app, 'GET', '/api/dashboard/ads', authHeader(otherId));
        assert.strictEqual(list.json.ads.length, 1);
        assert.strictEqual(list.json.ads[0].id, otherAd);
    });

    await test('newest-first ordering works', async () => {
        const res = await requestApp(app, 'GET', '/api/dashboard/ads', authHeader(ownerId));
        const titles = res.json.ads.map((ad) => ad.title);
        assert.deepStrictEqual(titles, [`New ${RUN_ID}`, `Sold ${RUN_ID}`, `Old ${RUN_ID}`]);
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
