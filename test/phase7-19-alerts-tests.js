/**
 * Phase 7.19 — Ad alerts tests
 * Run: node test/phase7-19-alerts-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
require('../src/modules/search/saved-searches-core-routes');
const routes = require('../src/modules/alerts/alerts-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdSearches = [];

function nextId() {
    seq += 1;
    return 889000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P719 ${RUN_ID}`, `p719_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p719_${RUN_ID}_${id}@test.local`, role: 'user'
        })}`
    };
}

function insertSearch(userId, name) {
    const row = db.prepare(
        `INSERT INTO saved_searches (user_id, name, query)
         VALUES (?, ?, ?)
         RETURNING id`
    ).get(userId, name, name);
    createdSearches.push(row.id);
    return row.id;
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
        try { db.prepare('DELETE FROM alerts WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM saved_searches WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.19 — Alerts Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);
    const searchId = insertSearch(ownerId, `P719 ${RUN_ID}`);
    insertSearch(otherId, `P719 other ${RUN_ID}`);
    let alertId;

    await test('unauth create', async () => {
        const res = await requestApp(app, 'POST', '/api/alerts', {}, {
            saved_search_id: searchId, name: 'Cars'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('create alert', async () => {
        const res = await requestApp(app, 'POST', '/api/alerts', authHeader(ownerId), {
            saved_search_id: searchId,
            name: 'هواتف للمقارنة',
            user_id: otherId
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.user_id), ownerId);
        assert.strictEqual(Number(res.json.saved_search_id), Number(searchId));
        assert.strictEqual(res.json.enabled, true);
        alertId = res.json.id;
    });

    await test('list own alerts', async () => {
        const res = await requestApp(app, 'GET', '/api/alerts', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.items.some((a) => a.id === alertId));
        assert.ok(res.json.items.every((a) => Number(a.user_id) === ownerId));
    });

    await test('ownership isolation', async () => {
        const res = await requestApp(app, 'GET', '/api/alerts', authHeader(otherId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(!res.json.items.some((a) => a.id === alertId));
    });

    await test('enable alert', async () => {
        db.prepare('UPDATE alerts SET enabled = 0 WHERE id = ?').run(alertId);
        const res = await requestApp(app, 'PATCH', `/api/alerts/${alertId}`, authHeader(ownerId), {
            enabled: true
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.enabled, true);
    });

    await test('disable alert', async () => {
        const res = await requestApp(app, 'PATCH', `/api/alerts/${alertId}`, authHeader(ownerId), {
            enabled: false
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.enabled, false);
    });

    await test('non-owner update blocked', async () => {
        const res = await requestApp(app, 'PATCH', `/api/alerts/${alertId}`, authHeader(otherId), {
            enabled: true
        });
        assert.strictEqual(res.status, 403);
    });

    await test('non-owner delete blocked', async () => {
        const res = await requestApp(app, 'DELETE', `/api/alerts/${alertId}`, authHeader(otherId));
        assert.strictEqual(res.status, 403);
        const still = db.prepare('SELECT id FROM alerts WHERE id = ?').get(alertId);
        assert.ok(still);
    });

    await test('delete alert', async () => {
        const res = await requestApp(app, 'DELETE', `/api/alerts/${alertId}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const gone = await requestApp(app, 'PATCH', `/api/alerts/${alertId}`, authHeader(ownerId), {
            enabled: true
        });
        assert.strictEqual(gone.status, 404);
    });

    await test('50-alert limit', async () => {
        const uid = nextId();
        createUser(uid);
        const sid = insertSearch(uid, 'limit-search');
        const insert = db.prepare(
            'INSERT INTO alerts (user_id, saved_search_id, name, enabled) VALUES (?, ?, ?, 1)'
        );
        db.transaction(() => {
            for (let i = 0; i < 50; i += 1) insert.run(uid, sid, `a${i}`);
        })();
        const res = await requestApp(app, 'POST', '/api/alerts', authHeader(uid), {
            saved_search_id: sid, name: 'overflow'
        });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'alert_limit_reached');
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
