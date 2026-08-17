/**
 * Phase 7.4 — Verification core tests
 * Run: node test/phase7-4-verification-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const verificationCoreRoutes = require('../src/modules/verification/verification-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdRequests = [];

function nextUserId() {
    userSeq += 1;
    return 874000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P74 ${RUN_ID}`, `p74_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p74_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', verificationCoreRoutes);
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
    for (const id of createdRequests) {
        try { db.prepare('DELETE FROM verification_requests WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM verification_requests WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.4 — Verification Core Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    const emptyId = nextUserId();
    createUser(ownerId);
    createUser(otherId);
    createUser(emptyId);

    await test('unauthenticated request is blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/verification/request', {}, {
            verification_type: 'seller'
        });
        assert.strictEqual(res.status, 401);
        const status = await requestApp(app, 'GET', '/api/verification/status');
        assert.strictEqual(status.status, 401);
    });

    await test('valid request is created', async () => {
        const res = await requestApp(app, 'POST', '/api/verification/request', authHeader(ownerId), {
            verification_type: 'seller'
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.ok(res.json.id);
        createdRequests.push(res.json.id);
        assert.strictEqual(res.json.status, 'pending');
        assert.strictEqual(res.json.verification_type, 'seller');
    });

    await test('duplicate pending request is rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/verification/request', authHeader(ownerId), {
            verification_type: 'business'
        });
        assert.strictEqual(res.status, 409);
        const count = db.prepare(
            "SELECT COUNT(*) AS c FROM verification_requests WHERE user_id = ? AND status = 'pending'"
        ).get(ownerId).c;
        assert.strictEqual(count, 1);
    });

    await test('invalid verification type is rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/verification/request', authHeader(otherId), {
            verification_type: 'admin'
        });
        assert.strictEqual(res.status, 400);
    });

    await test('status endpoint returns current request', async () => {
        const res = await requestApp(app, 'GET', '/api/verification/status', authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.status, 'pending');
        assert.strictEqual(res.json.verification_type, 'seller');
        assert.ok(res.json.submitted_at);
    });

    await test('status endpoint returns none when no request exists', async () => {
        const res = await requestApp(app, 'GET', '/api/verification/status', authHeader(emptyId));
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(res.json, { status: 'none' });
    });

    await test('user cannot access another user request', async () => {
        const res = await requestApp(app, 'GET', '/api/verification/status', authHeader(otherId));
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.status, 'none');
        assert.notStrictEqual(res.json.verification_type, 'seller');
        const owner = await requestApp(app, 'GET', '/api/verification/status', authHeader(ownerId));
        assert.strictEqual(owner.json.status, 'pending');
        assert.strictEqual(owner.json.verification_type, 'seller');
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
