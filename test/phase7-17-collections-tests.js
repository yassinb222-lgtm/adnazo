/**
 * Phase 7.17 — Marketplace collections tests
 * Run: node test/phase7-17-collections-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/collections/collections-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];

function nextId() {
    seq += 1;
    return 887000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P717 ${RUN_ID}`, `p717_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p717_${RUN_ID}_${id}@test.local`, role: 'user'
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
        try {
            const ids = db.prepare('SELECT id FROM collections WHERE user_id = ?').all(userId).map((r) => r.id);
            for (const id of ids) {
                db.prepare('DELETE FROM collection_ads WHERE collection_id = ?').run(id);
            }
            db.prepare('DELETE FROM collections WHERE user_id = ?').run(userId);
        } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const adId of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(adId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.17 — Collections Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);
    const adId = insertAd(ownerId, `P717 ad ${RUN_ID}`);
    let collectionId;

    await test('unauth create blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/collections', {}, { name: 'Cars' });
        assert.strictEqual(res.status, 401);
    });

    await test('create collection', async () => {
        const res = await requestApp(app, 'POST', '/api/collections', authHeader(ownerId), {
            name: 'سيارات أحلامي',
            user_id: otherId
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(res.json.name, 'سيارات أحلامي');
        assert.strictEqual(Number(res.json.user_id), ownerId);
        collectionId = res.json.id;
        assert.ok(collectionId);
    });

    await test('list collections', async () => {
        await requestApp(app, 'POST', '/api/collections', authHeader(otherId), { name: 'other-list' });
        const res = await requestApp(app, 'GET', '/api/collections', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(Array.isArray(res.json.items));
        assert.ok(res.json.items.every((c) => Number(c.user_id) === ownerId));
        assert.ok(res.json.items.some((c) => c.id === collectionId));
        assert.ok(!res.json.items.some((c) => c.name === 'other-list'));
    });

    await test('rename collection', async () => {
        const res = await requestApp(app, 'PATCH', `/api/collections/${collectionId}`, authHeader(ownerId), {
            name: 'عقارات الرباط'
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.name, 'عقارات الرباط');
    });

    await test('add ad', async () => {
        const res = await requestApp(app, 'POST', `/api/collections/${collectionId}/ads`, authHeader(ownerId), {
            ad_id: adId
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.ad_id), Number(adId));
        const detail = await requestApp(app, 'GET', `/api/collections/${collectionId}`, authHeader(ownerId));
        assert.strictEqual(detail.status, 200, detail.body);
        assert.strictEqual(detail.json.count, 1);
        assert.ok(detail.json.ads.some((a) => Number(a.id) === Number(adId)));
    });

    await test('duplicate ad blocked', async () => {
        const res = await requestApp(app, 'POST', `/api/collections/${collectionId}/ads`, authHeader(ownerId), {
            ad_id: adId
        });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'duplicate_ad');
    });

    await test('remove ad', async () => {
        const res = await requestApp(app, 'DELETE', `/api/collections/${collectionId}/ads/${adId}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const detail = await requestApp(app, 'GET', `/api/collections/${collectionId}`, authHeader(ownerId));
        assert.strictEqual(detail.json.count, 0);
    });

    await test('non-owner access denied', async () => {
        const getRes = await requestApp(app, 'GET', `/api/collections/${collectionId}`, authHeader(otherId));
        assert.strictEqual(getRes.status, 403);
        const patchRes = await requestApp(app, 'PATCH', `/api/collections/${collectionId}`, authHeader(otherId), {
            name: 'hacked'
        });
        assert.strictEqual(patchRes.status, 403);
        const addRes = await requestApp(app, 'POST', `/api/collections/${collectionId}/ads`, authHeader(otherId), {
            ad_id: adId
        });
        assert.strictEqual(addRes.status, 403);
        const missing = await requestApp(app, 'GET', '/api/collections/999999999', authHeader(ownerId));
        assert.strictEqual(missing.status, 404);
    });

    await test('owner delete', async () => {
        await requestApp(app, 'POST', `/api/collections/${collectionId}/ads`, authHeader(ownerId), { ad_id: adId });
        const res = await requestApp(app, 'DELETE', `/api/collections/${collectionId}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const gone = await requestApp(app, 'GET', `/api/collections/${collectionId}`, authHeader(ownerId));
        assert.strictEqual(gone.status, 404);
        const leftover = db.prepare('SELECT COUNT(*) AS c FROM collection_ads WHERE collection_id = ?').get(collectionId).c;
        assert.strictEqual(leftover, 0);
    });

    await test('collection limit enforced', async () => {
        const uid = nextId();
        createUser(uid);
        const insert = db.prepare('INSERT INTO collections (user_id, name) VALUES (?, ?)');
        db.transaction(() => {
            for (let i = 0; i < 100; i += 1) insert.run(uid, `n${i}`);
        })();
        const res = await requestApp(app, 'POST', '/api/collections', authHeader(uid), { name: 'overflow' });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'collection_limit_reached');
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
