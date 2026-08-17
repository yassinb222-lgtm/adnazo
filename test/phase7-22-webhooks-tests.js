/**
 * Phase 7.22 — Webhooks & API tokens tests
 * Run: node test/phase7-22-webhooks-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/integrations/integrations-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];

function nextId() {
    seq += 1;
    return 892000000 + (process.pid % 1000) * 10000 + seq;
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
    ).run(id, `P722 ${RUN_ID}`, `p722_${RUN_ID}_${id}@test.local`);
    createdUsers.push(id);
}

function authHeader(id) {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p722_${RUN_ID}_${id}@test.local`, role: 'user'
        })}`
    };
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
            const hooks = db.prepare('SELECT id FROM webhooks WHERE user_id = ?').all(userId);
            for (const h of hooks) {
                db.prepare('DELETE FROM integration_webhook_events WHERE webhook_id = ?').run(h.id);
            }
            db.prepare('DELETE FROM webhooks WHERE user_id = ?').run(userId);
            db.prepare('DELETE FROM integration_api_tokens WHERE user_id = ?').run(userId);
            db.prepare('DELETE FROM users WHERE id = ?').run(userId);
        } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.22 — Webhooks Tests ===\n');
    const app = buildApp();
    const ownerId = nextId();
    const otherId = nextId();
    createUser(ownerId);
    createUser(otherId);
    let webhookId;
    let rawToken;
    let tokenId;

    await test('unauthenticated access', async () => {
        const hook = await requestApp(app, 'POST', '/api/webhooks', {}, {
            url: 'https://example.com/hook', event_type: 'ad.created'
        });
        assert.strictEqual(hook.status, 401);
        const token = await requestApp(app, 'POST', '/api/api-tokens');
        assert.strictEqual(token.status, 401);
    });

    await test('create webhook', async () => {
        const res = await requestApp(app, 'POST', '/api/webhooks', authHeader(ownerId), {
            url: 'https://example.com/hook',
            event_type: 'ad.created'
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.user_id), ownerId);
        assert.ok(res.json.secret && String(res.json.secret).startsWith('whsec_'));
        webhookId = res.json.id;
        const testRes = await requestApp(app, 'POST', `/api/webhooks/${webhookId}/test`, authHeader(ownerId));
        assert.strictEqual(testRes.status, 201, testRes.body);
        assert.strictEqual(testRes.json.status, 'sent');
    });

    await test('list own webhooks', async () => {
        await requestApp(app, 'POST', '/api/webhooks', authHeader(otherId), {
            url: 'https://other.example/h', event_type: 'ad.created'
        });
        const res = await requestApp(app, 'GET', '/api/webhooks', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.items.every((w) => Number(w.user_id) === ownerId));
        assert.ok(res.json.items.some((w) => w.id === webhookId));
        assert.ok(res.json.items.every((w) => !w.secret));
    });

    await test('ownership isolation', async () => {
        const list = await requestApp(app, 'GET', '/api/webhooks', authHeader(otherId));
        assert.ok(!list.json.items.some((w) => w.id === webhookId));
        const testRes = await requestApp(app, 'POST', `/api/webhooks/${webhookId}/test`, authHeader(otherId));
        assert.strictEqual(testRes.status, 403);
        const del = await requestApp(app, 'DELETE', `/api/webhooks/${webhookId}`, authHeader(otherId));
        assert.strictEqual(del.status, 403);
    });

    await test('create token', async () => {
        const res = await requestApp(app, 'POST', '/api/api-tokens', authHeader(ownerId));
        assert.strictEqual(res.status, 201, res.body);
        assert.ok(res.json.token && res.json.token.startsWith('amt_'));
        rawToken = res.json.token;
        tokenId = res.json.id;
    });

    await test('raw token returned once', async () => {
        const list = await requestApp(app, 'GET', '/api/api-tokens', authHeader(ownerId));
        assert.strictEqual(list.status, 200, list.body);
        assert.ok(list.json.items.every((t) => !t.token));
        assert.ok(!JSON.stringify(list.json).includes(rawToken));
    });

    await test('hash stored only', async () => {
        const row = db.prepare('SELECT * FROM integration_api_tokens WHERE id = ?').get(tokenId);
        assert.ok(row.token_hash);
        assert.notStrictEqual(row.token_hash, rawToken);
        assert.ok(!JSON.stringify(row).includes(rawToken));
        assert.strictEqual(row.token_hash, routes.hashToken(rawToken));
    });

    await test('usage stats', async () => {
        const res = await requestApp(app, 'GET', '/api/api-tokens/usage', authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.token_count >= 1);
        assert.ok(res.json.webhook_count >= 1);
        assert.ok(res.json.event_count >= 1);
        const other = await requestApp(app, 'GET', '/api/api-tokens/usage', authHeader(otherId));
        assert.ok(other.json.token_count === 0);
    });

    await test('delete own webhook', async () => {
        const res = await requestApp(app, 'DELETE', `/api/webhooks/${webhookId}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
        const gone = await requestApp(app, 'DELETE', `/api/webhooks/${webhookId}`, authHeader(ownerId));
        assert.strictEqual(gone.status, 404);
    });

    await test('limits enforced', async () => {
        const uid = nextId();
        createUser(uid);
        const insHook = db.prepare(
            `INSERT INTO webhooks (user_id, url, event_type, secret) VALUES (?, ?, 'ad.created', 's')`
        );
        db.transaction(() => {
            for (let i = 0; i < 20; i += 1) insHook.run(uid, `https://example.com/h${i}`);
        })();
        const hookRes = await requestApp(app, 'POST', '/api/webhooks', authHeader(uid), {
            url: 'https://example.com/overflow', event_type: 'ad.created'
        });
        assert.strictEqual(hookRes.status, 400);
        assert.strictEqual(hookRes.json.error, 'webhook_limit_reached');

        const insTok = db.prepare(
            `INSERT INTO integration_api_tokens (user_id, token_hash, token_prefix) VALUES (?, ?, 'amt_xxxx')`
        );
        db.transaction(() => {
            for (let i = 0; i < 10; i += 1) insTok.run(uid, `hash_${uid}_${i}`);
        })();
        const tokRes = await requestApp(app, 'POST', '/api/api-tokens', authHeader(uid));
        assert.strictEqual(tokRes.status, 400);
        assert.strictEqual(tokRes.json.error, 'token_limit_reached');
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
