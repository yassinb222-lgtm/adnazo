/**
 * Phase 7.5 — Ad favorites analytics tests
 * Run: node test/phase7-5-analytics-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { decrementFavorite, getAdStats } = require('../src/modules/ads/ad-analytics');
const adsRoutes = require('../src/modules/ads/ads-routes');
const favoritesRoutes = require('../src/modules/favorites/favorites-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];

function nextUserId() {
    userSeq += 1;
    return 875000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `P75 ${RUN_ID}`, `p75_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p75_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function insertAd(advertiserId, title) {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived)
         VALUES (?, ?, 'active', 0)`
    ).run(advertiserId, title);
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', favoritesRoutes);
    app.use('/api', adsRoutes);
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
        try { db.prepare('DELETE FROM favorites WHERE ad_id = ?').run(adId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ad_analytics WHERE ad_id = ?').run(adId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM favorites WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.5 — Ad Analytics Tests ===\n');
    const app = buildApp();
    const userId = nextUserId();
    createUser(userId);
    const adA = insertAd(userId, `P75 A ${RUN_ID}`);
    const adB = insertAd(userId, `P75 B ${RUN_ID}`);

    await test('analytics row created automatically on successful ad GET', async () => {
        const res = await requestApp(app, 'GET', `/api/ads/${adA}`);
        assert.ok(res.status === 200, res.body);
        const row = db.prepare('SELECT * FROM ad_analytics WHERE ad_id = ?').get(adA);
        assert.ok(row);
        assert.strictEqual(Number(row.view_count), 1);
    });

    await test('view count increments', async () => {
        await requestApp(app, 'GET', `/api/ads/${adA}`);
        const stats = getAdStats(adA);
        assert.strictEqual(stats.view_count, 2);
    });

    await test('favorite count increments', async () => {
        const res = await requestApp(app, 'POST', '/api/favorites', authHeader(userId), { ad_id: adA });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(getAdStats(adA).favorite_count, 1);
    });

    await test('favorite count decrements', async () => {
        const res = await requestApp(app, 'DELETE', `/api/favorites/${adA}`, authHeader(userId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(getAdStats(adA).favorite_count, 0);
    });

    await test('favorite count never below zero', () => {
        decrementFavorite(adA);
        decrementFavorite(adA);
        assert.strictEqual(getAdStats(adA).favorite_count, 0);
    });

    await test('stats endpoint returns correct values', async () => {
        const res = await requestApp(app, 'GET', `/api/ads/${adA}/stats`);
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.ad_id, adA);
        assert.strictEqual(res.json.view_count, 2);
        assert.strictEqual(res.json.favorite_count, 0);
    });

    await test('repeated views accumulate correctly', async () => {
        await requestApp(app, 'GET', `/api/ads/${adA}`);
        await requestApp(app, 'GET', `/api/ads/${adA}`);
        const res = await requestApp(app, 'GET', `/api/ads/${adA}/stats`);
        assert.strictEqual(res.json.view_count, 4);
    });

    await test('analytics isolated per ad', async () => {
        await requestApp(app, 'GET', `/api/ads/${adB}`);
        await requestApp(app, 'POST', '/api/favorites', authHeader(userId), { ad_id: adB });
        const statsA = await requestApp(app, 'GET', `/api/ads/${adA}/stats`);
        const statsB = await requestApp(app, 'GET', `/api/ads/${adB}/stats`);
        assert.strictEqual(statsB.json.view_count, 1);
        assert.strictEqual(statsB.json.favorite_count, 1);
        assert.strictEqual(statsA.json.view_count, 4);
        assert.strictEqual(statsA.json.favorite_count, 0);
        assert.notStrictEqual(statsA.json.view_count, statsB.json.view_count);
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
