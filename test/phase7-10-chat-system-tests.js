/**
 * Phase 7.10 — Marketplace chat system tests
 * Run: node test/phase7-10-chat-system-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const chatService = require('../src/chat/chat-service');
const { socketCanAccessConversation } = require('../src/chat/chat-socket');
const chatCoreRoutes = require('../src/modules/chat/chat-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdConversations = [];

function nextUserId() {
    userSeq += 1;
    return 880000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId, name) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, name || `P710 ${RUN_ID}`, `p710_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p710_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', chatCoreRoutes);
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

function requestMultipart(app, reqPath, headers, fields, file) {
    return new Promise((resolve, reject) => {
        const boundary = '----Phase710Boundary';
        const chunks = [];
        for (const [name, value] of Object.entries(fields || {})) {
            chunks.push(Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
            ));
        }
        if (file) {
            chunks.push(Buffer.from(
                `--${boundary}\r\nContent-Disposition: form-data; name="attachment"; filename="${file.filename}"\r\nContent-Type: ${file.mimetype}\r\n\r\n`
            ));
            chunks.push(Buffer.isBuffer(file.body) ? file.body : Buffer.from(file.body));
            chunks.push(Buffer.from('\r\n'));
        }
        chunks.push(Buffer.from(`--${boundary}--\r\n`));
        const payload = Buffer.concat(chunks);

        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method: 'POST',
                headers: {
                    ...headers,
                    'Content-Type': `multipart/form-data; boundary=${boundary}`,
                    'Content-Length': payload.length
                }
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
            req.write(payload);
            req.end();
        });
    });
}

function cleanup() {
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM chat_blocks WHERE blocker_id = ? OR blocked_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM message_reads WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM conversation_participants WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM messages WHERE sender_id = ? OR receiver_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM conversations WHERE user1_id = ? OR user2_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const id of createdConversations) {
        try { db.prepare('DELETE FROM message_reads WHERE conversation_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM conversation_participants WHERE conversation_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM conversations WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.10 — Marketplace Chat System Tests ===\n');
    chatService.ensureSchema();
    const app = buildApp();
    const alice = nextUserId();
    const bob = nextUserId();
    const cara = nextUserId();
    const outsider = nextUserId();
    createUser(alice, `Alice ${RUN_ID}`);
    createUser(bob, `Bob ${RUN_ID}`);
    createUser(cara, `Cara ${RUN_ID}`);
    createUser(outsider, `Outsider ${RUN_ID}`);

    const convAb = chatService.createConversation(alice, bob);
    const convAc = chatService.createConversation(alice, cara);
    createdConversations.push(convAb.id, convAc.id);

    await test('unread count works', async () => {
        await requestApp(app, 'POST', '/api/chat/messages', authHeader(alice), {
            conversation_id: convAb.id,
            content: `hello bob ${RUN_ID}`
        });
        const res = await requestApp(app, 'GET', '/api/chat/conversations', authHeader(bob));
        assert.strictEqual(res.status, 200, res.body);
        const found = (res.json.conversations || []).find((c) => c.id === convAb.id);
        assert.ok(found);
        assert.ok(found.unread_count >= 1 || found.unreadCount >= 1);
        const aliceList = await requestApp(app, 'GET', '/api/chat/conversations', authHeader(alice));
        const aliceConv = (aliceList.json.conversations || []).find((c) => c.id === convAb.id);
        assert.strictEqual(Number(aliceConv.unread_count || aliceConv.unreadCount || 0), 0);
    });

    await test('mark as read works', async () => {
        const before = await requestApp(app, 'GET', '/api/chat/conversations', authHeader(bob));
        const beforeConv = (before.json.conversations || []).find((c) => c.id === convAb.id);
        assert.ok(Number(beforeConv.unread_count || beforeConv.unreadCount) >= 1);
        const res = await requestApp(app, 'PATCH', `/api/chat/conversations/${convAb.id}/read`, authHeader(bob));
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.success, true);
        const after = await requestApp(app, 'GET', '/api/chat/conversations', authHeader(bob));
        const afterConv = (after.json.conversations || []).find((c) => c.id === convAb.id);
        assert.strictEqual(Number(afterConv.unread_count || afterConv.unreadCount || 0), 0);
        const outsiderRead = await requestApp(
            app,
            'PATCH',
            `/api/chat/conversations/${convAb.id}/read`,
            authHeader(outsider)
        );
        assert.ok(outsiderRead.status === 403 || outsiderRead.status === 404);
    });

    await test('typing requires membership', () => {
        const outsiderSocket = {
            userId: outsider,
            rooms: new Set([`conversation_${convAb.id}`])
        };
        const memberNotJoined = {
            userId: alice,
            rooms: new Set()
        };
        const memberJoined = {
            userId: alice,
            rooms: new Set([`conversation_${convAb.id}`])
        };
        assert.strictEqual(socketCanAccessConversation(outsiderSocket, convAb.id), false);
        assert.strictEqual(socketCanAccessConversation(memberNotJoined, convAb.id), false);
        assert.strictEqual(socketCanAccessConversation(memberJoined, convAb.id), true);
    });

    await test('delivered status updates', async () => {
        const sent = await requestApp(app, 'POST', '/api/chat/messages', authHeader(alice), {
            conversation_id: convAb.id,
            content: `delivery ${RUN_ID}`
        });
        assert.ok(sent.status === 201 || sent.status === 200, sent.body);
        const messageId = sent.json.id;
        assert.strictEqual(sent.json.deliveryStatus || 'sent', 'sent');
        const result = chatService.markDelivered(messageId, bob);
        assert.strictEqual(result.deliveryStatus, 'delivered');
        const row = db.prepare('SELECT delivery_status FROM messages WHERE id = ?').get(messageId);
        assert.strictEqual(row.delivery_status, 'delivered');
    });

    await test('read status updates', async () => {
        const sent = await requestApp(app, 'POST', '/api/chat/messages', authHeader(alice), {
            conversation_id: convAb.id,
            content: `read-me ${RUN_ID}`
        });
        const messageId = sent.json.id;
        chatService.markDelivered(messageId, bob);
        const res = await requestApp(app, 'PATCH', `/api/chat/conversations/${convAb.id}/read`, authHeader(bob));
        assert.strictEqual(res.json.success, true);
        const row = db.prepare('SELECT delivery_status FROM messages WHERE id = ?').get(messageId);
        assert.strictEqual(row.delivery_status, 'read');
        const readRow = db.prepare(
            'SELECT * FROM message_reads WHERE message_id = ? AND user_id = ?'
        ).get(messageId, bob);
        assert.ok(readRow);
    });

    await test('blocked user cannot message', async () => {
        const block = await requestApp(app, 'POST', `/api/users/${bob}/block`, authHeader(alice));
        assert.ok(block.status === 201 || block.status === 200, block.body);
        const res = await requestApp(app, 'POST', '/api/chat/messages', authHeader(bob), {
            conversation_id: convAb.id,
            content: `blocked ping ${RUN_ID}`
        });
        assert.strictEqual(res.status, 403, res.body);
        await requestApp(app, 'DELETE', `/api/users/${bob}/block`, authHeader(alice));
    });

    await test('blocked user cannot create conversation', async () => {
        const block = await requestApp(app, 'POST', `/api/users/${outsider}/block`, authHeader(alice));
        assert.ok(block.status === 201 || block.status === 200, block.body);
        const res = await requestApp(app, 'POST', '/api/chat/conversations', authHeader(outsider), {
            participant_id: alice
        });
        assert.strictEqual(res.status, 403, res.body);
        await requestApp(app, 'DELETE', `/api/users/${outsider}/block`, authHeader(alice));
    });

    await test('attachment allowlist is enforced', async () => {
        const res = await requestMultipart(
            app,
            '/api/chat/messages',
            authHeader(alice),
            { conversation_id: String(convAb.id), content: 'file' },
            { filename: 'malware.exe', mimetype: 'application/octet-stream', body: Buffer.from('MZ') }
        );
        assert.strictEqual(res.status, 400, res.body);
        const gif = await requestMultipart(
            app,
            '/api/chat/messages',
            authHeader(alice),
            { conversation_id: String(convAb.id), content: 'gif' },
            { filename: 'x.gif', mimetype: 'image/gif', body: Buffer.from('GIF89a') }
        );
        assert.strictEqual(gif.status, 400, gif.body);
    });

    await test('attachment size limit is enforced', async () => {
        const res = await requestMultipart(
            app,
            '/api/chat/messages',
            authHeader(alice),
            { conversation_id: String(convAb.id), content: 'big' },
            {
                filename: 'photo.jpg',
                mimetype: 'image/jpeg',
                body: Buffer.alloc(10 * 1024 * 1024 + 1, 1)
            }
        );
        assert.strictEqual(res.status, 400, res.body);
    });

    await test('conversation ordering is correct', async () => {
        db.prepare("UPDATE conversations SET updated_at = '2026-01-01 10:00:00', last_message_at = '2026-01-01 10:00:00' WHERE id = ?")
            .run(convAb.id);
        db.prepare("UPDATE conversations SET updated_at = '2026-06-01 10:00:00', last_message_at = '2026-06-01 10:00:00' WHERE id = ?")
            .run(convAc.id);
        const res = await requestApp(app, 'GET', '/api/chat/conversations', authHeader(alice));
        assert.strictEqual(res.status, 200, res.body);
        const ids = (res.json.conversations || []).map((c) => c.id);
        assert.ok(ids.indexOf(convAc.id) < ids.indexOf(convAb.id));
        const newer = (res.json.conversations || []).find((c) => c.id === convAc.id);
        assert.ok(newer.last_message !== undefined || newer.lastMessage !== undefined);
        assert.ok(newer.updated_at || newer.updatedAt);
        assert.ok(Array.isArray(newer.participants));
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
