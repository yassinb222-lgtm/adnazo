/**
 * Phase 7.12 — Production operations tests
 * Run: node test/phase7-12-operations-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = process.env.REDIS_DISABLED || 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { getMetrics, tableCount } = require('../src/modules/operations/operations-core');
const { recordError, getRecentErrors } = require('../src/modules/operations/error-hooks');
const operationsCoreRoutes = require('../src/modules/operations/operations-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];

function nextUserId() {
    userSeq += 1;
    return 882000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId, role = 'user') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `P712 ${RUN_ID}`, `p712_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p712_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', operationsCoreRoutes);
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
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.12 — Production Operations Tests ===\n');
    const app = buildApp();
    const userId = nextUserId();
    const adminId = nextUserId();
    createUser(userId, 'user');
    createUser(adminId, 'admin');

    await test('unauthenticated health is blocked', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/health');
        assert.strictEqual(res.status, 401);
    });

    await test('non-admin health is blocked', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/health', authHeader(userId));
        assert.strictEqual(res.status, 403);
    });

    await test('admin health returns operations fields', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/health', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.database);
        assert.ok(res.json.redis);
        assert.ok(res.json.meilisearch);
        assert.ok(typeof res.json.uptime === 'number');
        assert.ok(res.json.memory_usage);
        assert.ok(res.json.node_version);
        assert.strictEqual(res.json.database, 'ok');
        assert.ok(String(res.json.node_version).startsWith('v'));
    });

    await test('admin metrics returns platform counts', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/metrics', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        for (const key of [
            'users_count',
            'advertisers_count',
            'ads_count',
            'conversations_count',
            'reports_count',
            'verification_requests_count'
        ]) {
            assert.ok(typeof res.json[key] === 'number', key);
            assert.ok(res.json[key] >= 0, key);
        }
        assert.ok(res.json.users_count >= 2);
    });

    await test('metrics match database counts', () => {
        const metrics = getMetrics();
        assert.strictEqual(metrics.users_count, tableCount('users'));
        assert.strictEqual(metrics.ads_count, tableCount('ads'));
        assert.strictEqual(metrics.conversations_count, tableCount('conversations'));
    });

    await test('admin backups returns status and retention', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/backups', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.backup_status);
        assert.ok(typeof res.json.retention_count === 'number');
        assert.ok('latest_backup_at' in res.json);
    });

    await test('admin readiness returns deployment flags', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/readiness', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        for (const key of [
            'ssl_configured',
            'redis_available',
            'meilisearch_available',
            'smtp_configured',
            'meta_token_present',
            'google_key_present'
        ]) {
            assert.strictEqual(typeof res.json[key], 'boolean', key);
        }
    });

    await test('error tracking hook records errors', () => {
        recordError(new Error(`p712 boom ${RUN_ID}`), 'test');
        const rows = getRecentErrors(20);
        assert.ok(rows.some((row) => String(row.message).includes(`p712 boom ${RUN_ID}`)));
    });

    await test('operations dashboard page is read-only', () => {
        const dash = path.join(__dirname, '..', 'admin-operations-dashboard.html');
        assert.ok(fs.existsSync(dash));
        const html = fs.readFileSync(dash, 'utf8');
        assert.ok(html.includes('health'));
        assert.ok(html.includes('metrics'));
        assert.ok(html.includes('readiness'));
        assert.ok(html.includes('backup'));
        assert.ok(/read-only|no destructive actions/i.test(html));
        assert.ok(html.includes('/api/admin/system/health'));
        assert.ok(!html.includes('method="POST"'));
    });

    await test('aggregated dashboard payload is read-only snapshot', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/system/dashboard', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.health);
        assert.ok(res.json.metrics);
        assert.ok(res.json.backups);
        assert.ok(res.json.readiness);
        const userRes = await requestApp(app, 'GET', '/api/admin/system/dashboard', authHeader(userId));
        assert.strictEqual(userRes.status, 403);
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
