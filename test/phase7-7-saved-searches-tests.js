/**
 * Phase 7.7 — Saved searches core tests
 * Run: node test/phase7-7-saved-searches-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const savedSearchesCoreRoutes = require('../src/modules/search/saved-searches-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdSearches = [];

function nextUserId() {
    userSeq += 1;
    return 877000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P77 ${RUN_ID}`, `p77_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p77_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', savedSearchesCoreRoutes);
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
    for (const id of createdSearches) {
        try { db.prepare('DELETE FROM saved_searches WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM saved_searches WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.7 — Saved Searches Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    const limitUserId = nextUserId();
    createUser(ownerId);
    createUser(otherId);
    createUser(limitUserId);

    await test('unauthenticated create is blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/saved-searches', {}, {
            name: 'x',
            query: 'Samsung'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('authenticated create succeeds', async () => {
        const res = await requestApp(app, 'POST', '/api/saved-searches', authHeader(ownerId), {
            name: 'هواتف سامسونج',
            query: 'Samsung',
            filters: { category: 'electronics', city: 'Rabat' }
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.ok(res.json.id);
        assert.strictEqual(res.json.message, 'saved');
        createdSearches.push(res.json.id);
    });

    await test('list returns only current user searches', async () => {
        const other = await requestApp(app, 'POST', '/api/saved-searches', authHeader(otherId), {
            name: 'Other',
            query: 'iPhone'
        });
        createdSearches.push(other.json.id);
        const res = await requestApp(app, 'GET', '/api/saved-searches', authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json));
        assert.ok(res.json.every((row) => Number(row.user_id) === ownerId));
        assert.ok(!res.json.some((row) => row.query === 'iPhone'));
    });

    await test('owner delete succeeds', async () => {
        const created = await requestApp(app, 'POST', '/api/saved-searches', authHeader(ownerId), {
            name: 'to-delete',
            query: 'Pixel'
        });
        createdSearches.push(created.json.id);
        const res = await requestApp(app, 'DELETE', `/api/saved-searches/${created.json.id}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        const row = db.prepare('SELECT id FROM saved_searches WHERE id = ?').get(created.json.id);
        assert.strictEqual(row, undefined);
    });

    await test('delete of another user search is blocked', async () => {
        const ownerList = await requestApp(app, 'GET', '/api/saved-searches', authHeader(ownerId));
        const ownerSearchId = ownerList.json[0].id;
        const res = await requestApp(app, 'DELETE', `/api/saved-searches/${ownerSearchId}`, authHeader(otherId));
        assert.strictEqual(res.status, 404);
        const still = db.prepare('SELECT id FROM saved_searches WHERE id = ?').get(ownerSearchId);
        assert.ok(still);
    });

    await test('newest-first ordering works', async () => {
        const older = await requestApp(app, 'POST', '/api/saved-searches', authHeader(ownerId), {
            name: 'older',
            query: 'Nokia'
        });
        createdSearches.push(older.json.id);
        db.prepare("UPDATE saved_searches SET created_at = '2026-01-01 10:00:00' WHERE id = ?").run(older.json.id);
        const newer = await requestApp(app, 'POST', '/api/saved-searches', authHeader(ownerId), {
            name: 'newer',
            query: 'Xiaomi'
        });
        createdSearches.push(newer.json.id);
        db.prepare("UPDATE saved_searches SET created_at = '2026-06-01 10:00:00' WHERE id = ?").run(newer.json.id);
        const res = await requestApp(app, 'GET', '/api/saved-searches', authHeader(ownerId));
        const names = res.json.map((row) => row.name);
        assert.ok(names.indexOf('newer') < names.indexOf('older'));
    });

    await test('filters stored correctly', async () => {
        const res = await requestApp(app, 'GET', '/api/saved-searches', authHeader(ownerId));
        const samsung = res.json.find((row) => row.query === 'Samsung');
        assert.ok(samsung);
        assert.deepStrictEqual(samsung.filters, { category: 'electronics', city: 'Rabat' });
    });

    await test('50-search limit is enforced', async () => {
        const insert = db.prepare(
            `INSERT INTO saved_searches (user_id, name, query, filters_json)
             VALUES (?, ?, ?, NULL)`
        );
        for (let i = 0; i < 50; i += 1) {
            const info = insert.run(limitUserId, `n${i}`, `q${i}`);
            createdSearches.push(info.lastInsertRowid);
        }
        const res = await requestApp(app, 'POST', '/api/saved-searches', authHeader(limitUserId), {
            name: 'overflow',
            query: 'overflow'
        });
        assert.strictEqual(res.status, 400);
        const count = db.prepare('SELECT COUNT(*) AS c FROM saved_searches WHERE user_id = ?').get(limitUserId).c;
        assert.strictEqual(count, 50);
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
