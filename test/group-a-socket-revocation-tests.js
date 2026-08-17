/**
 * Group A3 — Socket.IO token_version session revocation.
 * Run: node test/group-a-socket-revocation-tests.js
 */
const assert = require('assert');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const {
    revokeAllSessionsForUser,
    ensureTokenVersionColumn,
    TOKEN_VERSION_CLAIM
} = require('../src/modules/auth/session-revocation');
const chatSocket = require('../src/chat/chat-socket');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];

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

function nextUserId() {
    userSeq += 1;
    return 942000000 + (process.pid % 1000) * 10000 + userSeq;
}

function createUser(userId) {
    ensureTokenVersionColumn();
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role, token_version)
         VALUES (?, ?, ?, ?, ?, 0)`
    ).run(userId, `GAsock ${RUN_ID}`, `gasock_${RUN_ID}_${userId}@test.local`, 'test-hash', 'user');
    createdUsers.push(userId);
}

function tokenFor(userId, extra = {}) {
    return generateJWT({
        id: userId,
        email: `gasock_${RUN_ID}_${userId}@test.local`,
        role: 'user',
        ...extra
    });
}

function handshake(token) {
    return new Promise((resolve) => {
        const socket = {
            handshake: { auth: { token }, headers: {} },
            emit() {},
            disconnect() { socket.disconnected = true; }
        };
        chatSocket.authenticateSocket(socket, (err) => {
            resolve({ err, socket });
        });
    });
}

async function run() {
    console.log('\nGroup A Socket.IO token-version revocation\n');

    await test('valid current token → socket authentication succeeds', async () => {
        const userId = nextUserId();
        createUser(userId);
        const { err, socket } = await handshake(tokenFor(userId));
        assert.ok(!err, err && err.message);
        assert.strictEqual(socket.userId, userId);
    });

    await test('old token after password reset → rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        const oldToken = tokenFor(userId);
        revokeAllSessionsForUser(userId);
        const { err } = await handshake(oldToken);
        assert.ok(err);
        assert.strictEqual(err.message, 'Unauthorized');
    });

    await test('forged tv → rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        const forged = jwt.sign(
            { id: userId, email: 'x', role: 'user', [TOKEN_VERSION_CLAIM]: 99 },
            process.env.JWT_SECRET
        );
        const { err } = await handshake(forged);
        assert.ok(err);
        assert.strictEqual(err.message, 'Unauthorized');
    });

    await test('wrong signature → rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        const bad = jwt.sign({ id: userId, role: 'user', tv: 0 }, 'wrong-secret-not-the-server-secret!!');
        const { err } = await handshake(bad);
        assert.ok(err);
        assert.strictEqual(err.message, 'Unauthorized');
    });

    await test('missing tv is accepted when live token_version is 0', async () => {
        const userId = nextUserId();
        createUser(userId);
        const token = jwt.sign({ id: userId, role: 'user' }, process.env.JWT_SECRET);
        const { err, socket } = await handshake(token);
        assert.ok(!err, err && err.message);
        assert.strictEqual(socket.userId, userId);
    });

    await test('DB failure → fail closed', async () => {
        const userId = nextUserId();
        createUser(userId);
        const original = db.prepare.bind(db);
        db.prepare = () => {
            throw new Error('simulated sqlite failure');
        };
        try {
            const { err } = await handshake(tokenFor(userId));
            assert.ok(err);
            assert.strictEqual(err.message, 'Authentication unavailable');
        } finally {
            db.prepare = original;
        }
    });

    await test('new login after reset is accepted', async () => {
        const userId = nextUserId();
        createUser(userId);
        const oldToken = tokenFor(userId);
        revokeAllSessionsForUser(userId);
        const { err: oldErr } = await handshake(oldToken);
        assert.ok(oldErr);
        const { err, socket } = await handshake(tokenFor(userId));
        assert.ok(!err, err && err.message);
        assert.strictEqual(socket.userId, userId);
    });

    await test('open socket sendMessage is rejected after revocation', async () => {
        const userId = nextUserId();
        createUser(userId);
        const { err, socket } = await handshake(tokenFor(userId));
        assert.ok(!err);
        revokeAllSessionsForUser(userId);
        socket.sessionCheckedAt = 0;
        const ok = chatSocket.assertOpenSocketSession(socket, { force: true });
        assert.strictEqual(ok, false);
        assert.strictEqual(socket.disconnected, true);
    });

    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }

    console.log(`\nGroup A socket revocation results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
