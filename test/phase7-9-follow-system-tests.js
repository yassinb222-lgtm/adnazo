/**
 * Phase 7.9 — Advertiser follow system core tests
 * Run: node test/phase7-9-follow-system-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const followCoreRoutes = require('../src/modules/advertisers/follow-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAdvertisers = [];

function nextUserId() {
    userSeq += 1;
    return 879000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P79 ${RUN_ID}`, `p79_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function insertAdvertiser(id, companyName) {
    db.prepare(
        `INSERT INTO advertisers (id, company_name, email)
         VALUES (?, ?, ?)`
    ).run(id, companyName, `p79_${RUN_ID}_${id}@adv.local`);
    createdAdvertisers.push(id);
    return id;
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p79_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', followCoreRoutes);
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
        try { db.prepare('DELETE FROM advertiser_followers WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const advertiserId of createdAdvertisers) {
        try { db.prepare('DELETE FROM advertiser_followers WHERE advertiser_id = ?').run(advertiserId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM advertisers WHERE id = ?').run(advertiserId); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.9 — Advertiser Follow System Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    const limitUserId = nextUserId();
    createUser(ownerId);
    createUser(otherId);
    createUser(limitUserId);

    const advA = insertAdvertiser(nextUserId(), `P79 Co A ${RUN_ID}`);
    const advB = insertAdvertiser(nextUserId(), `P79 Co B ${RUN_ID}`);
    const advC = insertAdvertiser(nextUserId(), `P79 Co C ${RUN_ID}`);
    const advLimit = insertAdvertiser(nextUserId(), `P79 Co Limit ${RUN_ID}`);

    await test('unauthenticated follow is blocked', async () => {
        const res = await requestApp(app, 'POST', `/api/advertisers/${advA}/follow`);
        assert.strictEqual(res.status, 401);
        const list = await requestApp(app, 'GET', '/api/following');
        assert.strictEqual(list.status, 401);
        const unf = await requestApp(app, 'DELETE', `/api/advertisers/${advA}/follow`);
        assert.strictEqual(unf.status, 401);
    });

    await test('authenticated follow succeeds', async () => {
        const res = await requestApp(app, 'POST', `/api/advertisers/${advA}/follow`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.message, 'followed');
        const row = db.prepare(
            'SELECT * FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?'
        ).get(ownerId, advA);
        assert.ok(row);
    });

    await test('duplicate follow does not create duplicate row', async () => {
        const res = await requestApp(app, 'POST', `/api/advertisers/${advA}/follow`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.message, 'followed');
        const count = db.prepare(
            'SELECT COUNT(*) AS c FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?'
        ).get(ownerId, advA).c;
        assert.strictEqual(count, 1);
    });

    await test('unfollow succeeds', async () => {
        const res = await requestApp(app, 'DELETE', `/api/advertisers/${advA}/follow`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.message, 'unfollowed');
        const row = db.prepare(
            'SELECT id FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?'
        ).get(ownerId, advA);
        assert.strictEqual(row, undefined);
    });

    await test('following list returns only current user follows', async () => {
        await requestApp(app, 'POST', `/api/advertisers/${advA}/follow`, authHeader(ownerId));
        await requestApp(app, 'POST', `/api/advertisers/${advB}/follow`, authHeader(ownerId));
        await requestApp(app, 'POST', `/api/advertisers/${advC}/follow`, authHeader(otherId));
        const res = await requestApp(app, 'GET', '/api/following', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(Array.isArray(res.json.items));
        const ids = res.json.items.map((item) => item.advertiser_id);
        assert.ok(ids.includes(advA));
        assert.ok(ids.includes(advB));
        assert.ok(!ids.includes(advC));
    });

    await test('followers count is correct', async () => {
        const res = await requestApp(app, 'GET', `/api/advertisers/${advA}/followers-count`);
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.advertiser_id, advA);
        assert.strictEqual(res.json.followers_count, 1);
        await requestApp(app, 'POST', `/api/advertisers/${advA}/follow`, authHeader(otherId));
        const after = await requestApp(app, 'GET', `/api/advertisers/${advA}/followers-count`);
        assert.strictEqual(after.json.followers_count, 2);
    });

    await test('pagination works', async () => {
        db.prepare(
            "UPDATE advertiser_followers SET created_at = '2026-01-01 10:00:00' WHERE user_id = ? AND advertiser_id = ?"
        ).run(ownerId, advA);
        db.prepare(
            "UPDATE advertiser_followers SET created_at = '2026-06-01 10:00:00' WHERE user_id = ? AND advertiser_id = ?"
        ).run(ownerId, advB);
        const first = await requestApp(app, 'GET', '/api/following?limit=1&offset=0', authHeader(ownerId));
        const second = await requestApp(app, 'GET', '/api/following?limit=1&offset=1', authHeader(ownerId));
        assert.strictEqual(first.json.items.length, 1);
        assert.strictEqual(second.json.items.length, 1);
        assert.strictEqual(first.json.items[0].advertiser_id, advB);
        assert.strictEqual(second.json.items[0].advertiser_id, advA);
        assert.notStrictEqual(first.json.items[0].advertiser_id, second.json.items[0].advertiser_id);
    });

    await test('follow limit is enforced', async () => {
        const insert = db.prepare(
            'INSERT INTO advertiser_followers (user_id, advertiser_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
        );
        const tx = db.transaction(() => {
            for (let i = 0; i < 5000; i += 1) {
                insert.run(limitUserId, 930000000 + i);
            }
        });
        tx();
        const res = await requestApp(app, 'POST', `/api/advertisers/${advLimit}/follow`, authHeader(limitUserId));
        assert.strictEqual(res.status, 400, res.body);
        assert.strictEqual(res.json.error, 'follow_limit_reached');
        const count = db.prepare(
            'SELECT COUNT(*) AS c FROM advertiser_followers WHERE user_id = ?'
        ).get(limitUserId).c;
        assert.strictEqual(count, 5000);
        const extra = db.prepare(
            'SELECT id FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?'
        ).get(limitUserId, advLimit);
        assert.strictEqual(extra, undefined);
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
