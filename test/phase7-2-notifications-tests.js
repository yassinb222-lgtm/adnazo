/**
 * Phase 7.2 — Notifications core tests
 * Run: node test/phase7-2-notifications-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const notificationsCoreRoutes = require('../src/modules/notifications/notifications-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdNotifications = [];

function nextUserId() {
    userSeq += 1;
    return 872000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P72 ${RUN_ID}`, `p72_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p72_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function insertNotification(userId, title, createdAt) {
    const info = db.prepare(
        `INSERT INTO notifications (user_id, type, title, message, is_read, created_at)
         VALUES (?, 'system', ?, ?, 0, ?)`
    ).run(userId, title, `${title} body`, createdAt);
    createdNotifications.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', notificationsCoreRoutes);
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
    for (const id of createdNotifications) {
        try { db.prepare('DELETE FROM notifications WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.2 — Notifications Core Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    createUser(ownerId);
    createUser(otherId);

    insertNotification(ownerId, `A-${RUN_ID}`, '2026-01-01 10:00:00');
    insertNotification(ownerId, `B-${RUN_ID}`, '2026-01-02 10:00:00');
    insertNotification(ownerId, `C-${RUN_ID}`, '2026-01-03 10:00:00');
    const otherNoteId = insertNotification(otherId, `X-${RUN_ID}`, '2026-01-04 10:00:00');

    await test('unauthenticated GET /api/notifications is blocked', async () => {
        const res = await requestApp(app, 'GET', '/api/notifications');
        assert.strictEqual(res.status, 401);
    });

    await test('unauthenticated PATCH /api/notifications/read is blocked', async () => {
        const res = await requestApp(app, 'PATCH', '/api/notifications/read', {}, { notification_id: 1 });
        assert.strictEqual(res.status, 401);
    });

    await test('user sees only own notifications, newest first', async () => {
        const res = await requestApp(app, 'GET', '/api/notifications', authHeader(ownerId));
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.total, 3);
        const titles = res.json.notifications.map((n) => n.title);
        assert.deepStrictEqual(titles, [`C-${RUN_ID}`, `B-${RUN_ID}`, `A-${RUN_ID}`]);
        assert.ok(res.json.notifications.every((n) => Number(n.user_id) === ownerId));
        assert.ok(!titles.includes(`X-${RUN_ID}`));
    });

    await test('pagination works', async () => {
        const page1 = await requestApp(app, 'GET', '/api/notifications?limit=2&offset=0', authHeader(ownerId));
        const page2 = await requestApp(app, 'GET', '/api/notifications?limit=2&offset=2', authHeader(ownerId));
        assert.strictEqual(page1.status, 200);
        assert.strictEqual(page1.json.notifications.length, 2);
        assert.strictEqual(page1.json.limit, 2);
        assert.strictEqual(page1.json.offset, 0);
        assert.strictEqual(page1.json.total, 3);
        assert.strictEqual(page2.json.notifications.length, 1);
        assert.strictEqual(page2.json.offset, 2);
        assert.strictEqual(page1.json.notifications[0].title, `C-${RUN_ID}`);
        assert.strictEqual(page2.json.notifications[0].title, `A-${RUN_ID}`);
    });

    await test('mark own notification as read', async () => {
        const list = await requestApp(app, 'GET', '/api/notifications?limit=1', authHeader(ownerId));
        const id = list.json.notifications[0].id;
        const res = await requestApp(app, 'PATCH', '/api/notifications/read', authHeader(ownerId), {
            notification_id: id
        });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.notification.is_read, true);
        assert.strictEqual(Number(res.json.notification.id), id);
    });

    await test('cannot mark another user notification', async () => {
        const res = await requestApp(app, 'PATCH', '/api/notifications/read', authHeader(ownerId), {
            notification_id: otherNoteId
        });
        assert.strictEqual(res.status, 404);
        const row = db.prepare('SELECT is_read FROM notifications WHERE id = ?').get(otherNoteId);
        assert.ok(row.is_read === 0 || row.is_read === false);
    });

    await test('read state persists', async () => {
        const list = await requestApp(app, 'GET', '/api/notifications', authHeader(ownerId));
        const newest = list.json.notifications.find((n) => n.title === `C-${RUN_ID}`);
        assert.ok(newest);
        assert.strictEqual(newest.is_read, true);
        const dbRow = db.prepare('SELECT is_read FROM notifications WHERE id = ?').get(newest.id);
        assert.ok(dbRow.is_read === 1 || dbRow.is_read === true);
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
