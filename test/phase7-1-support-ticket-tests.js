/**
 * Phase 7.1 — Support ticket system tests
 * Run: node test/phase7-1-support-ticket-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const supportRoutes = require('../src/modules/enterprise/enterprise-support-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdTickets = [];

function nextUserId() {
    userSeq += 1;
    return 871000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P71 ${RUN_ID}`, `p71_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p71_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', supportRoutes);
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
    for (const id of createdTickets) {
        try { db.prepare('DELETE FROM support_messages WHERE ticket_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM support_tickets WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.1 — Support Ticket Tests ===\n');
    const app = buildApp();
    const ownerId = nextUserId();
    const otherId = nextUserId();
    createUser(ownerId);
    createUser(otherId);

    await test('tables exist', () => {
        const tickets = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='support_tickets'").get();
        const messages = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='support_messages'").get();
        assert.ok(tickets);
        assert.ok(messages);
    });

    await test('unauthenticated POST /api/support/tickets returns 401', async () => {
        const res = await requestApp(app, 'POST', '/api/support/tickets', {}, { subject: 'x' });
        assert.strictEqual(res.status, 401);
    });

    await test('POST /api/support/tickets creates an open ticket for the caller', async () => {
        const res = await requestApp(app, 'POST', '/api/support/tickets', authHeader(ownerId), {
            subject: `Need help ${RUN_ID}`,
            description: 'Cannot publish ad',
            priority: 'high'
        });
        assert.strictEqual(res.status, 201);
        assert.ok(res.json.ticketId);
        createdTickets.push(res.json.ticketId);
        assert.strictEqual(res.json.ticket.status, 'open');
        assert.strictEqual(Number(res.json.ticket.user_id), ownerId);
        assert.strictEqual(res.json.ticket.subject, `Need help ${RUN_ID}`);
    });

    await test('GET /api/support/tickets returns only the caller tickets', async () => {
        const other = await requestApp(app, 'POST', '/api/support/tickets', authHeader(otherId), {
            subject: `Other ${RUN_ID}`
        });
        createdTickets.push(other.json.ticketId);
        const mine = await requestApp(app, 'GET', '/api/support/tickets', authHeader(ownerId));
        assert.strictEqual(mine.status, 200);
        assert.ok(Array.isArray(mine.json));
        assert.ok(mine.json.every((row) => Number(row.user_id) === ownerId));
        assert.ok(mine.json.some((row) => row.subject === `Need help ${RUN_ID}`));
        assert.ok(!mine.json.some((row) => row.subject === `Other ${RUN_ID}`));
    });

    await test('POST /api/support/tickets/:id/reply rejects other users', async () => {
        const ticketId = createdTickets[0];
        const res = await requestApp(app, 'POST', `/api/support/tickets/${ticketId}/reply`, authHeader(otherId), {
            message: 'hijack'
        });
        assert.strictEqual(res.status, 404);
    });

    await test('owner can reply; message is stored', async () => {
        const ticketId = createdTickets[0];
        const res = await requestApp(app, 'POST', `/api/support/tickets/${ticketId}/reply`, authHeader(ownerId), {
            message: 'Still broken'
        });
        assert.strictEqual(res.status, 201);
        assert.strictEqual(res.json.message.message, 'Still broken');
        const row = db.prepare('SELECT * FROM support_messages WHERE ticket_id = ?').get(ticketId);
        assert.ok(row);
        assert.strictEqual(Number(row.user_id), ownerId);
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
