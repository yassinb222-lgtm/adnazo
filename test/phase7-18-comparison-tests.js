/**
 * Phase 7.18 — Ad comparison tests
 * Run: node test/phase7-18-comparison-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/ads/comparison-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];

function nextId() {
    seq += 1;
    return 888000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P718 ${RUN_ID}`, `p718_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p718_${RUN_ID}_${id}@test.local`, role: 'user'
        })}`
    };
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
        try { db.prepare('DELETE FROM comparison_ads WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.18 — Comparison Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);
    const ad1 = insertAd(ownerId, `P718 a1 ${RUN_ID}`);
    const ad2 = insertAd(ownerId, `P718 a2 ${RUN_ID}`);

    await test('unauth blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/comparison', {}, { ad_id: ad1 });
        assert.strictEqual(res.status, 401);
    });

    await test('add ad', async () => {
        const res = await requestApp(app, 'POST', '/api/comparison', authHeader(ownerId), { ad_id: ad1 });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.ad_id), Number(ad1));
        assert.strictEqual(Number(res.json.user_id), ownerId);
    });

    await test('duplicate add', async () => {
        const res = await requestApp(app, 'POST', '/api/comparison', authHeader(ownerId), { ad_id: ad1 });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'duplicate_ad');
    });

    await test('list compare items', async () => {
        await requestApp(app, 'POST', '/api/comparison', authHeader(ownerId), { ad_id: ad2 });
        const res = await requestApp(app, 'GET', '/api/comparison', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.count >= 2);
        const ids = res.json.items.map((i) => Number(i.ad_id));
        assert.ok(ids.includes(Number(ad1)));
        assert.ok(ids.includes(Number(ad2)));
        const row = res.json.items[0];
        assert.ok('title' in row && 'price' in row && 'category' in row);
        assert.ok('advertiser' in row && 'city' in row && 'condition' in row);
        assert.ok('created_at' in row && 'view_count' in row && 'favorite_count' in row);
    });

    await test('ownership isolation', async () => {
        await requestApp(app, 'POST', '/api/comparison', authHeader(otherId), { ad_id: ad1 });
        const other = await requestApp(app, 'GET', '/api/comparison', authHeader(otherId));
        assert.ok(other.json.items.every((i) => Number(i.ad_id) === Number(ad1)));
        const owner = await requestApp(app, 'GET', '/api/comparison', authHeader(ownerId));
        assert.ok(owner.json.items.some((i) => Number(i.ad_id) === Number(ad2)));
        const steal = await requestApp(app, 'DELETE', `/api/comparison/${ad2}`, authHeader(otherId));
        assert.strictEqual(steal.status, 404);
    });

    await test('remove item', async () => {
        const res = await requestApp(app, 'DELETE', `/api/comparison/${ad2}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const list = await requestApp(app, 'GET', '/api/comparison', authHeader(ownerId));
        assert.ok(!list.json.items.some((i) => Number(i.ad_id) === Number(ad2)));
    });

    await test('inactive ads excluded', async () => {
        const inactive = insertAd(ownerId, `P718 inactive ${RUN_ID}`, 'pending');
        const blocked = await requestApp(app, 'POST', '/api/comparison', authHeader(ownerId), { ad_id: inactive });
        assert.strictEqual(blocked.status, 400);
        const later = insertAd(ownerId, `P718 later ${RUN_ID}`);
        const added = await requestApp(app, 'POST', '/api/comparison', authHeader(ownerId), { ad_id: later });
        assert.strictEqual(added.status, 201, added.body);
        db.prepare("UPDATE ads SET status = 'archived' WHERE id = ?").run(later);
        const list = await requestApp(app, 'GET', '/api/comparison', authHeader(ownerId));
        assert.ok(!list.json.items.some((i) => Number(i.ad_id) === Number(later)));
    });

    await test('5-item limit', async () => {
        const uid = nextId();
        createUser(uid);
        db.prepare('DELETE FROM comparison_ads WHERE user_id = ?').run(uid);
        const ads = [];
        for (let i = 0; i < 5; i += 1) ads.push(insertAd(uid, `lim ${i}`));
        for (const id of ads) {
            const r = await requestApp(app, 'POST', '/api/comparison', authHeader(uid), { ad_id: id });
            assert.strictEqual(r.status, 201, r.body);
        }
        const extra = insertAd(uid, 'overflow');
        const res = await requestApp(app, 'POST', '/api/comparison', authHeader(uid), { ad_id: extra });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'comparison_limit_reached');
    });

    await test('clear comparison', async () => {
        const res = await requestApp(app, 'DELETE', '/api/comparison', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const list = await requestApp(app, 'GET', '/api/comparison', authHeader(ownerId));
        assert.strictEqual(list.json.count, 0);
        const leftover = db.prepare('SELECT COUNT(*) AS c FROM comparison_ads WHERE user_id = ?').get(ownerId).c;
        assert.strictEqual(leftover, 0);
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
