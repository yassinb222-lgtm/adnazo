/**
 * Phase 7.20 — Ad promotions tests
 * Run: node test/phase7-20-promotions-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/promotions/promotions-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];

function nextId() {
    seq += 1;
    return 890000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P720 ${RUN_ID}`, `p720_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p720_${RUN_ID}_${id}@test.local`, role: 'user'
        })}`
    };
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
    app.use('/api', routes);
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
                hostname: '127.0.0.1', port, path: reqPath, method, headers: reqHeaders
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
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function cleanup() {
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM ad_promotions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.20 — Promotions Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);
    const ownAd = insertAd(ownerId, `P720 own ${RUN_ID}`);
    const otherAd = insertAd(otherId, `P720 other ${RUN_ID}`);
    let promoId;

    await test('unauthenticated create rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/promotions', {}, { ad_id: ownAd });
        assert.strictEqual(res.status, 401);
    });

    await test('create promotion', async () => {
        const res = await requestApp(app, 'POST', '/api/promotions', authHeader(ownerId), { ad_id: ownAd });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.user_id), ownerId);
        assert.strictEqual(Number(res.json.ad_id), Number(ownAd));
        assert.strictEqual(res.json.status, 'active');
        assert.ok(res.json.expires_at);
        promoId = res.json.id;
    });

    await test('own ad only', async () => {
        const res = await requestApp(app, 'POST', '/api/promotions', authHeader(ownerId), { ad_id: otherAd });
        assert.strictEqual(res.status, 403);
    });

    await test('list own promotions', async () => {
        const res = await requestApp(app, 'GET', '/api/promotions', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.items.some((p) => p.id === promoId));
        assert.ok(res.json.items.every((p) => Number(p.user_id) === ownerId));
        assert.ok(res.json.active.some((p) => p.id === promoId));
    });

    await test('ownership isolation', async () => {
        const res = await requestApp(app, 'GET', '/api/promotions', authHeader(otherId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(!res.json.items.some((p) => p.id === promoId));
    });

    await test('delete foreign promotion rejected', async () => {
        const res = await requestApp(app, 'DELETE', `/api/promotions/${promoId}`, authHeader(otherId));
        assert.strictEqual(res.status, 403);
    });

    await test('delete own promotion', async () => {
        const res = await requestApp(app, 'DELETE', `/api/promotions/${promoId}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const gone = await requestApp(app, 'DELETE', `/api/promotions/${promoId}`, authHeader(ownerId));
        assert.strictEqual(gone.status, 404);
    });

    await test('invalid ad rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/promotions', authHeader(ownerId), { ad_id: 999999999 });
        assert.strictEqual(res.status, 404);
    });

    await test('10-promotion limit enforced', async () => {
        const uid = nextId();
        createUser(uid);
        const ad = insertAd(uid, 'limit-ad');
        const insert = db.prepare(
            `INSERT INTO ad_promotions (user_id, ad_id, expires_at, status)
             VALUES (?, ?, datetime('now', '+7 days'), 'active')`
        );
        db.transaction(() => {
            for (let i = 0; i < 10; i += 1) insert.run(uid, ad);
        })();
        const res = await requestApp(app, 'POST', '/api/promotions', authHeader(uid), { ad_id: ad });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'promotion_limit_reached');
    });

    await test('expired promotions not returned as active', async () => {
        const created = await requestApp(app, 'POST', '/api/promotions', authHeader(ownerId), { ad_id: ownAd });
        assert.strictEqual(created.status, 201, created.body);
        db.prepare(
            `UPDATE ad_promotions SET expires_at = datetime('now', '-1 day'), status = 'active' WHERE id = ?`
        ).run(created.json.id);
        const res = await requestApp(app, 'GET', '/api/promotions', authHeader(ownerId));
        assert.ok(!res.json.active.some((p) => p.id === created.json.id));
        const row = res.json.items.find((p) => p.id === created.json.id);
        assert.ok(row);
        assert.strictEqual(row.status, 'expired');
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
