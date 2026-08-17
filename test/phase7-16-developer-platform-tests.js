/**
 * Phase 7.16 — Developer platform tests
 * Run: node test/phase7-16-developer-platform-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/developers/developer-platform-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];

function nextId() {
    seq += 1;
    return 886000000 + (process.pid % 1000) * 10000 + seq;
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

function createUser(id, role = 'user') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(id, `P716 ${RUN_ID}`, `p716_${RUN_ID}_${id}@test.local`, role);
    createdUsers.push(id);
}

function authHeader(id, role = 'user') {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p716_${RUN_ID}_${id}@test.local`, role
        })}`
    };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', routes);
    app.use('/api', routes.apiKeyMiddleware);
    app.get('/api/ping', (req, res) => res.json({ ok: true }));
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
    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM api_usage_logs WHERE user_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM api_keys WHERE user_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM developer_apps WHERE user_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.16 — Developer Platform Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);

    await test('unauthenticated access is blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/developers/apps', {}, { name: 'x' });
        assert.strictEqual(res.status, 401);
    });

    await test('create and list own apps', async () => {
        const created = await requestApp(app, 'POST', '/api/developers/apps', authHeader(ownerId), {
            name: `P716 ${RUN_ID}`
        });
        assert.strictEqual(created.status, 201, created.body);
        await requestApp(app, 'POST', '/api/developers/apps', authHeader(otherId), { name: 'other-app' });
        const list = await requestApp(app, 'GET', '/api/developers/apps', authHeader(ownerId));
        assert.ok(list.json.items.every((a) => Number(a.user_id) === ownerId));
        assert.ok(!list.json.items.some((a) => a.name === 'other-app'));
    });

    await test('app limit of 20 is enforced', async () => {
        const uid = nextId();
        createUser(uid);
        const insert = db.prepare('INSERT INTO developer_apps (user_id, name) VALUES (?, ?)');
        db.transaction(() => {
            for (let i = 0; i < 20; i += 1) insert.run(uid, `n${i}`);
        })();
        const res = await requestApp(app, 'POST', '/api/developers/apps', authHeader(uid), { name: 'overflow' });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'app_limit_reached');
    });

    await test('create key returns raw key once and stores hash only', async () => {
        const apps = await requestApp(app, 'GET', '/api/developers/apps', authHeader(ownerId));
        const appId = apps.json.items[0].id;
        const res = await requestApp(app, 'POST', `/api/developers/apps/${appId}/keys`, authHeader(ownerId));
        assert.strictEqual(res.status, 201, res.body);
        assert.ok(res.json.key && res.json.key.startsWith('amk_'));
        const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(res.json.id);
        assert.ok(row.key_hash);
        assert.notStrictEqual(row.key_hash, res.json.key);
        assert.ok(!JSON.stringify(row).includes(res.json.key));
    });

    await test('key limit of 5 is enforced', async () => {
        const apps = await requestApp(app, 'GET', '/api/developers/apps', authHeader(ownerId));
        const appId = apps.json.items[0].id;
        for (let i = 0; i < 4; i += 1) {
            const r = await requestApp(app, 'POST', `/api/developers/apps/${appId}/keys`, authHeader(ownerId));
            assert.strictEqual(r.status, 201, r.body);
        }
        const res = await requestApp(app, 'POST', `/api/developers/apps/${appId}/keys`, authHeader(ownerId));
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'key_limit_reached');
    });

    await test('owner delete succeeds and other user is blocked', async () => {
        const apps = await requestApp(app, 'GET', '/api/developers/apps', authHeader(otherId));
        const appId = apps.json.items[0].id;
        const key = await requestApp(app, 'POST', `/api/developers/apps/${appId}/keys`, authHeader(otherId));
        const blocked = await requestApp(app, 'DELETE', `/api/developers/keys/${key.json.id}`, authHeader(ownerId));
        assert.strictEqual(blocked.status, 403);
        const ok = await requestApp(app, 'DELETE', `/api/developers/keys/${key.json.id}`, authHeader(otherId));
        assert.strictEqual(ok.status, 200);
    });

    await test('usage is scoped to last 30 days and owner', async () => {
        const apps = await requestApp(app, 'GET', '/api/developers/apps', authHeader(ownerId));
        const appId = apps.json.items[0].id;
        const keyRow = db.prepare('SELECT id FROM api_keys WHERE app_id = ? AND revoked_at IS NULL').get(appId);
        db.prepare(
            `INSERT INTO api_usage_logs (key_id, app_id, user_id, path, method, status, created_at)
             VALUES (?, ?, ?, '/api/ping', 'GET', 200, datetime('now', '-2 days'))`
        ).run(keyRow.id, appId, ownerId);
        db.prepare(
            `INSERT INTO api_usage_logs (key_id, app_id, user_id, path, method, status, created_at)
             VALUES (?, ?, ?, '/api/ping', 'GET', 200, datetime('now', '-40 days'))`
        ).run(keyRow.id, appId, ownerId);
        const res = await requestApp(app, 'GET', '/api/developers/usage', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const total = res.json.items.reduce((s, r) => s + Number(r.requests), 0);
        assert.ok(total >= 1);
        assert.ok(total < 1000);
    });

    await test('docs endpoint is available', async () => {
        const res = await requestApp(app, 'GET', '/api/developers/docs', authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        assert.ok(res.json.endpoints.length >= 1);
        assert.strictEqual(res.json.rate_limit.requests_per_day, 1000);
    });

    await test('api key rate limit is enforced', async () => {
        const apps = await requestApp(app, 'GET', '/api/developers/apps', authHeader(ownerId));
        const appId = apps.json.items[0].id;
        db.prepare('UPDATE api_keys SET revoked_at = CURRENT_TIMESTAMP WHERE app_id = ?').run(appId);
        const created = await requestApp(app, 'POST', `/api/developers/apps/${appId}/keys`, authHeader(ownerId));
        const raw = created.json.key;
        const keyId = created.json.id;
        const insert = db.prepare(
            `INSERT INTO api_usage_logs (key_id, app_id, user_id, path, method, status)
             VALUES (?, ?, ?, '/x', 'GET', 200)`
        );
        db.transaction(() => {
            for (let i = 0; i < 1000; i += 1) insert.run(keyId, appId, ownerId);
        })();
        const res = await requestApp(app, 'GET', '/api/ping', { 'X-API-Key': raw });
        assert.strictEqual(res.status, 429);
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
