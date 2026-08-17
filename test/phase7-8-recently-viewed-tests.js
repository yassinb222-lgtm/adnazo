/**
 * Phase 7.8 — Recently viewed ads core tests
 * Run: node test/phase7-8-recently-viewed-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const adsRoutes = require('../src/modules/ads/ads-routes');
const recentlyViewedCoreRoutes = require('../src/modules/ads/recently-viewed-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];

function nextUserId() {
    userSeq += 1;
    return 878000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P78 ${RUN_ID}`, `p78_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p78_${RUN_ID}_${userId}@test.local`,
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
    app.use('/api', recentlyViewedCoreRoutes);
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
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM recently_viewed_ads WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM recently_viewed_ads WHERE ad_id = ?').run(adId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ad_analytics WHERE ad_id = ?').run(adId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.8 — Recently Viewed Ads Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    const limitUserId = nextUserId();
    createUser(ownerId);
    createUser(otherId);
    createUser(limitUserId);

    const adA = insertAd(ownerId, `P78 A ${RUN_ID}`);
    const adB = insertAd(ownerId, `P78 B ${RUN_ID}`);
    const adC = insertAd(ownerId, `P78 C ${RUN_ID}`);
    const adOther = insertAd(otherId, `P78 Other ${RUN_ID}`);
    const adLimit = insertAd(limitUserId, `P78 Limit ${RUN_ID}`);

    await test('unauthenticated access is blocked', async () => {
        const list = await requestApp(app, 'GET', '/api/recently-viewed');
        assert.strictEqual(list.status, 401);
        const clear = await requestApp(app, 'DELETE', '/api/recently-viewed');
        assert.strictEqual(clear.status, 401);
        const one = await requestApp(app, 'DELETE', `/api/recently-viewed/${adA}`);
        assert.strictEqual(one.status, 401);
    });

    await test('successful ad open creates history', async () => {
        const anon = await requestApp(app, 'GET', `/api/ads/${adA}`);
        assert.strictEqual(anon.status, 200, anon.body);
        const none = db.prepare(
            'SELECT COUNT(*) AS c FROM recently_viewed_ads WHERE ad_id = ?'
        ).get(adA).c;
        assert.strictEqual(none, 0);

        const res = await requestApp(app, 'GET', `/api/ads/${adA}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const row = db.prepare(
            'SELECT * FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(ownerId, adA);
        assert.ok(row);
        assert.ok(row.viewed_at);
    });

    await test('reopening ad updates timestamp not duplicate row', async () => {
        db.prepare(
            "UPDATE recently_viewed_ads SET viewed_at = '2020-01-01 00:00:00' WHERE user_id = ? AND ad_id = ?"
        ).run(ownerId, adA);
        const before = db.prepare(
            'SELECT viewed_at FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(ownerId, adA).viewed_at;
        const res = await requestApp(app, 'GET', `/api/ads/${adA}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        const rows = db.prepare(
            'SELECT * FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).all(ownerId, adA);
        assert.strictEqual(rows.length, 1);
        assert.notStrictEqual(rows[0].viewed_at, before);
    });

    await test('list returns only current user history', async () => {
        await requestApp(app, 'GET', `/api/ads/${adOther}`, authHeader(otherId));
        await requestApp(app, 'GET', `/api/ads/${adB}`, authHeader(ownerId));
        const res = await requestApp(app, 'GET', '/api/recently-viewed', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(Array.isArray(res.json.items));
        const ids = res.json.items.map((item) => item.id);
        assert.ok(ids.includes(adA));
        assert.ok(ids.includes(adB));
        assert.ok(!ids.includes(adOther));
        assert.ok(res.json.items.every((item) => item.title && item.status && item.viewed_at));
    });

    await test('single delete works', async () => {
        const res = await requestApp(app, 'DELETE', `/api/recently-viewed/${adB}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const row = db.prepare(
            'SELECT id FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(ownerId, adB);
        assert.strictEqual(row, undefined);
        const still = db.prepare(
            'SELECT id FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(ownerId, adA);
        assert.ok(still);
        const otherStill = db.prepare(
            'SELECT id FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(otherId, adOther);
        assert.ok(otherStill);
    });

    await test('clear-all works', async () => {
        await requestApp(app, 'GET', `/api/ads/${adC}`, authHeader(ownerId));
        const res = await requestApp(app, 'DELETE', '/api/recently-viewed', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const count = db.prepare(
            'SELECT COUNT(*) AS c FROM recently_viewed_ads WHERE user_id = ?'
        ).get(ownerId).c;
        assert.strictEqual(count, 0);
        const otherCount = db.prepare(
            'SELECT COUNT(*) AS c FROM recently_viewed_ads WHERE user_id = ?'
        ).get(otherId).c;
        assert.ok(otherCount > 0);
    });

    await test('newest-first ordering works', async () => {
        await requestApp(app, 'GET', `/api/ads/${adA}`, authHeader(ownerId));
        await requestApp(app, 'GET', `/api/ads/${adB}`, authHeader(ownerId));
        db.prepare(
            "UPDATE recently_viewed_ads SET viewed_at = '2026-01-01 10:00:00' WHERE user_id = ? AND ad_id = ?"
        ).run(ownerId, adA);
        db.prepare(
            "UPDATE recently_viewed_ads SET viewed_at = '2026-06-01 10:00:00' WHERE user_id = ? AND ad_id = ?"
        ).run(ownerId, adB);
        const res = await requestApp(app, 'GET', '/api/recently-viewed', authHeader(ownerId));
        const ids = res.json.items.map((item) => item.id);
        assert.ok(ids.indexOf(adB) < ids.indexOf(adA));
    });

    await test('1000-item retention works', async () => {
        const insert = db.prepare(
            'INSERT INTO recently_viewed_ads (user_id, ad_id, viewed_at) VALUES (?, ?, ?)'
        );
        const tx = db.transaction(() => {
            for (let i = 0; i < 1000; i += 1) {
                insert.run(limitUserId, 910000000 + i, '2020-01-01 00:00:00');
            }
        });
        tx();
        const oldest = db.prepare(
            `SELECT id FROM recently_viewed_ads
             WHERE user_id = ?
             ORDER BY viewed_at ASC, id ASC
             LIMIT 1`
        ).get(limitUserId);
        const res = await requestApp(app, 'GET', `/api/ads/${adLimit}`, authHeader(limitUserId));
        assert.strictEqual(res.status, 200, res.body);
        const count = db.prepare(
            'SELECT COUNT(*) AS c FROM recently_viewed_ads WHERE user_id = ?'
        ).get(limitUserId).c;
        assert.strictEqual(count, 1000);
        const keptNew = db.prepare(
            'SELECT id FROM recently_viewed_ads WHERE user_id = ? AND ad_id = ?'
        ).get(limitUserId, adLimit);
        assert.ok(keptNew);
        const oldestGone = db.prepare(
            'SELECT id FROM recently_viewed_ads WHERE id = ?'
        ).get(oldest.id);
        assert.strictEqual(oldestGone, undefined);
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
