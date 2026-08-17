/**
 * Phase 7.15 — User preferences tests
 * Run: node test/phase7-15-user-preferences-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const prefsRoutes = require('../src/modules/user/preferences-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];

function nextId() {
    seq += 1;
    return 885000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P715 ${RUN_ID}`, `p715_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id,
            email: `p715_${RUN_ID}_${id}@test.local`,
            role: 'user'
        })}`
    };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', prefsRoutes);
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
        try { db.prepare('DELETE FROM user_preferences WHERE user_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.15 — User Preferences Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);

    await test('auth protection blocks unauthenticated access', async () => {
        const get = await requestApp(app, 'GET', '/api/user/preferences');
        const patch = await requestApp(app, 'PATCH', '/api/user/preferences', {}, { theme: 'dark' });
        assert.strictEqual(get.status, 401);
        assert.strictEqual(patch.status, 401);
    });

    await test('get preferences returns defaults', async () => {
        const res = await requestApp(app, 'GET', '/api/user/preferences', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.user_id, ownerId);
        assert.strictEqual(res.json.language, 'ar');
        assert.strictEqual(res.json.theme, 'light');
        assert.strictEqual(res.json.notifications_enabled, true);
    });

    await test('update preferences succeeds', async () => {
        const res = await requestApp(app, 'PATCH', '/api/user/preferences', authHeader(ownerId), {
            language: 'en',
            theme: 'dark',
            notifications_enabled: false
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.language, 'en');
        assert.strictEqual(res.json.theme, 'dark');
        assert.strictEqual(res.json.notifications_enabled, false);
        const again = await requestApp(app, 'GET', '/api/user/preferences', authHeader(ownerId));
        assert.strictEqual(again.json.theme, 'dark');
    });

    await test('validation rejects invalid fields', async () => {
        const lang = await requestApp(app, 'PATCH', '/api/user/preferences', authHeader(ownerId), { language: 'xx' });
        const theme = await requestApp(app, 'PATCH', '/api/user/preferences', authHeader(ownerId), { theme: 'neon' });
        const notif = await requestApp(app, 'PATCH', '/api/user/preferences', authHeader(ownerId), { notifications_enabled: 'yes' });
        assert.strictEqual(lang.status, 400);
        assert.strictEqual(theme.status, 400);
        assert.strictEqual(notif.status, 400);
    });

    await test('ownership protection blocks updating another user', async () => {
        const res = await requestApp(app, 'PATCH', '/api/user/preferences', authHeader(ownerId), {
            user_id: otherId,
            theme: 'system'
        });
        assert.strictEqual(res.status, 403);
        const other = await requestApp(app, 'GET', '/api/user/preferences', authHeader(otherId));
        assert.strictEqual(other.json.theme, 'light');
        assert.strictEqual(other.json.user_id, otherId);
    });

    await test('default values remain isolated per user', async () => {
        const owner = await requestApp(app, 'GET', '/api/user/preferences', authHeader(ownerId));
        const other = await requestApp(app, 'GET', '/api/user/preferences', authHeader(otherId));
        assert.strictEqual(owner.json.theme, 'dark');
        assert.strictEqual(other.json.theme, 'light');
        assert.strictEqual(other.json.language, 'ar');
        assert.strictEqual(other.json.notifications_enabled, true);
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
