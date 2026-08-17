/**
 * P0 global session revocation after password reset.
 * Run: node test/p0-session-revocation-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT, verifyJWT } = require('../src/security');
const { generateAuthToken } = require('../src/modules/auth/auth-helpers');
const { auth } = require('../src/middleware/legacy-auth');
const { auth: modularAuth } = require('../src/middleware/auth');
const { revokeToken, checkRevoked, isTokenRevoked } = require('../src/middleware/security');
const {
    GENERIC_FORGOT_MESSAGE,
    issueResetToken,
    findValidResetRow,
    hashToken,
    ensurePasswordResetTable
} = require('../src/modules/auth/password-reset');
const {
    ensureTokenVersionColumn,
    loadTokenVersion,
    revokeAllSessionsForUser,
    assertJwtSessionValid,
    TOKEN_VERSION_CLAIM
} = require('../src/modules/auth/session-revocation');
const authRoutes = require('../src/modules/auth/auth-routes');
const mobileBackendService = require('../mobile-backend-service');
const mobileSessionManager = require('../src/mobile/mobile-session-manager');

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
    return 928000000 + (process.pid % 1000) * 10000 + userSeq;
}

function ensureSchema() {
    ensurePasswordResetTable();
    ensureTokenVersionColumn();
    db.exec(`
        CREATE TABLE IF NOT EXISTS mobile_auth_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            device_id INTEGER,
            access_token TEXT,
            refresh_token TEXT,
            expires_at TEXT,
            is_active INTEGER DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS mb_device_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            device_id INTEGER,
            refresh_token TEXT,
            is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME
        );
    `);
}

async function createUser(userId, role = 'user', password = 'OldPass123!') {
    const hash = await bcrypt.hash(password, 10);
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `P0Sess ${RUN_ID}`, `p0sess_${RUN_ID}_${userId}@test.local`, hash, role);
    createdUsers.push(userId);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

function cleanupUser(userId) {
    try { db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    try { db.prepare('DELETE FROM mobile_auth_tokens WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    try { db.prepare('DELETE FROM mb_device_sessions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    try { db.prepare('DELETE FROM mobile_sessions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function tokenFor(user) {
    return generateAuthToken(user);
}

function runAuth(middleware, token) {
    return new Promise((resolve) => {
        const req = { headers: { authorization: token ? `Bearer ${token}` : '' } };
        const res = {
            statusCode: 200,
            body: null,
            status(code) { this.statusCode = code; return this; },
            json(data) { this.body = data; resolve({ status: this.statusCode, body: data }); return this; }
        };
        middleware(req, res, () => resolve({ status: 200, user: req.user, next: true }));
    });
}

function requestApp(app, method, path, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            const payload = body != null ? JSON.stringify(body) : null;
            const reqHeaders = { ...headers };
            if (payload && !reqHeaders['Content-Type']) {
                reqHeaders['Content-Type'] = 'application/json';
            }
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path,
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

async function resetPasswordHttp(app, userId, password = 'NewPass123!') {
    const token = issueResetToken(userId);
    const res = await requestApp(app, 'POST', '/api/reset-password', {}, { token, password });
    return { resetToken: token, res };
}

async function run() {
    console.log('\nP0 session revocation after password reset\n');
    ensureSchema();
    const app = express();
    app.use(express.json());
    app.use(checkRevoked);
    app.use('/api', authRoutes);
    app.get('/api/session-probe', auth, (req, res) => {
        res.json({ ok: true, id: req.user.id, role: req.user.role });
    });
    app.get('/api/modular-probe', modularAuth, (req, res) => {
        res.json({ ok: true, id: req.user.id });
    });

    await test('Test 1: Old web JWT before password reset → 401', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const oldJwt = tokenFor(user);
            const before = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(before.status, 200);
            const { res } = await resetPasswordHttp(app, userId);
            assert.strictEqual(res.status, 200);
            const after = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(after.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 2: New web JWT after password reset → works', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const { res } = await resetPasswordHttp(app, userId);
            assert.strictEqual(res.status, 200);
            const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
            const newJwt = tokenFor(fresh);
            const after = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${newJwt}`
            });
            assert.strictEqual(after.status, 200);
            assert.strictEqual(after.json.id, userId);
            void user;
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 3: Old mobile access token → 401', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const session = mobileSessionManager.createSession(userId, `dev-a-${userId}`);
            const before = await mobileSessionManager.validateAccessToken(session.accessToken);
            assert.ok(before);
            const { res } = await resetPasswordHttp(app, userId);
            assert.strictEqual(res.status, 200);
            const after = await mobileSessionManager.validateAccessToken(session.accessToken);
            assert.strictEqual(after, null);
            assert.strictEqual(mobileSessionManager.refreshSession(session.refreshToken), null);
            void user;
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 4: New mobile access token → works', async () => {
        const userId = nextUserId();
        await createUser(userId);
        try {
            await resetPasswordHttp(app, userId);
            const session = mobileSessionManager.createSession(userId, `dev-b-${userId}`);
            const valid = await mobileSessionManager.validateAccessToken(session.accessToken);
            assert.ok(valid);
            assert.strictEqual(Number(valid.userId), userId);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 5: Old mobile refresh token → rejected', async () => {
        const userId = nextUserId();
        await createUser(userId);
        try {
            const created = mobileBackendService.createAuthTokens(userId, 1);
            assert.ok(mobileBackendService.refreshAuthTokens(created.refresh_token));
            const { res } = await resetPasswordHttp(app, userId);
            assert.strictEqual(res.status, 200);
            assert.strictEqual(mobileBackendService.refreshAuthTokens(created.refresh_token), null);

            const hashed = require('crypto').createHash('sha256').update(`rt-${userId}`).digest('hex');
            db.prepare(
                `INSERT INTO mb_device_sessions (user_id, device_id, refresh_token, is_active, expires_at)
                 VALUES (?, 1, ?, 1, datetime('now', '+30 days'))`
            ).run(userId, hashed);
            await resetPasswordHttp(app, userId);
            const session = db.prepare(
                'SELECT is_active FROM mb_device_sessions WHERE user_id = ?'
            ).get(userId);
            assert.strictEqual(Number(session.is_active), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 6: New mobile refresh token → works', async () => {
        const userId = nextUserId();
        await createUser(userId);
        try {
            await resetPasswordHttp(app, userId);
            const created = mobileBackendService.createAuthTokens(userId, 2);
            const refreshed = mobileBackendService.refreshAuthTokens(created.refresh_token);
            assert.ok(refreshed);
            assert.ok(refreshed.access_token);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 7: Two devices → both invalidated', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const deviceA = tokenFor(user);
            const deviceB = tokenFor(user);
            await resetPasswordHttp(app, userId);
            const a = await requestApp(app, 'GET', '/api/session-probe', { Authorization: `Bearer ${deviceA}` });
            const b = await requestApp(app, 'GET', '/api/session-probe', { Authorization: `Bearer ${deviceB}` });
            assert.strictEqual(a.status, 401);
            assert.strictEqual(b.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 8: Browser + mobile → both invalidated', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const browserJwt = tokenFor(user);
            const mobile = mobileSessionManager.createSession(userId, `dev-c-${userId}`);
            const opaque = mobileBackendService.createAuthTokens(userId, 3);
            await resetPasswordHttp(app, userId);
            const web = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${browserJwt}`
            });
            assert.strictEqual(web.status, 401);
            assert.strictEqual(await mobileSessionManager.validateAccessToken(mobile.accessToken), null);
            assert.strictEqual(mobileBackendService.refreshAuthTokens(opaque.refresh_token), null);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 9: Admin old session → rejected', async () => {
        const userId = nextUserId();
        const admin = await createUser(userId, 'admin');
        try {
            const oldJwt = tokenFor(admin);
            const before = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(before.status, 200);
            assert.strictEqual(before.json.role, 'admin');
            await resetPasswordHttp(app, userId);
            const after = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(after.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 10: Admin new session → works', async () => {
        const userId = nextUserId();
        await createUser(userId, 'admin');
        try {
            await resetPasswordHttp(app, userId);
            const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
            const newJwt = tokenFor(fresh);
            const after = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${newJwt}`
            });
            assert.strictEqual(after.status, 200);
            assert.strictEqual(after.json.role, 'admin');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 11: Password reset with invalid token does NOT revoke sessions', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const jwtToken = tokenFor(user);
            const beforeVersion = loadTokenVersion(userId).version;
            const res = await requestApp(app, 'POST', '/api/reset-password', {}, {
                token: 'not-a-valid-reset-token',
                password: 'NewPass123!'
            });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(loadTokenVersion(userId).version, beforeVersion);
            const still = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${jwtToken}`
            });
            assert.strictEqual(still.status, 200);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 12: Weak password rejected → does NOT revoke sessions', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const jwtToken = tokenFor(user);
            const resetToken = issueResetToken(userId);
            const beforeVersion = loadTokenVersion(userId).version;
            const weak = await requestApp(app, 'POST', '/api/reset-password', {}, {
                token: resetToken,
                password: 'weak'
            });
            assert.strictEqual(weak.status, 400);
            assert.ok(findValidResetRow(resetToken));
            assert.strictEqual(loadTokenVersion(userId).version, beforeVersion);
            const still = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${jwtToken}`
            });
            assert.strictEqual(still.status, 200);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 13: Successful reset → exactly one revocation version update', async () => {
        const userId = nextUserId();
        await createUser(userId);
        try {
            const before = loadTokenVersion(userId).version;
            const { res } = await resetPasswordHttp(app, userId);
            assert.strictEqual(res.status, 200);
            const after = loadTokenVersion(userId).version;
            assert.strictEqual(after, before + 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 14: Existing logout behavior remains correct', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const sessionA = tokenFor(user);
            // Distinct JWT (issuer/audience) so logout of A cannot collide with B
            // when both would otherwise share the same iat-second payload.
            const sessionB = generateJWT(user);
            await revokeToken(sessionA);
            const revoked = await runAuth(checkRevoked, sessionA);
            assert.strictEqual(revoked.status, 401);
            const other = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${sessionB}`
            });
            assert.strictEqual(other.status, 200, 'logout must not globally revoke other sessions');
            assert.strictEqual(await isTokenRevoked(sessionA), true);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 15: Token tampering remains rejected', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const good = tokenFor(user);
            const parts = good.split('.');
            const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
            payload[TOKEN_VERSION_CLAIM] = 999;
            const tampered = `${parts[0]}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${parts[2]}`;
            const res = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${tampered}`
            });
            assert.strictEqual(res.status, 401);
            const forged = jwt.sign(
                { id: userId, email: user.email, role: 'admin', tv: 0 },
                'wrong-secret',
                { expiresIn: '7d' }
            );
            const forgedRes = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${forged}`
            });
            assert.strictEqual(forgedRes.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 16: Expired tokens remain rejected', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const expired = jwt.sign(
                { id: user.id, email: user.email, role: user.role, tv: 0 },
                process.env.JWT_SECRET,
                { expiresIn: -10 }
            );
            const res = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${expired}`
            });
            assert.strictEqual(res.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Client cannot keep a session by forging a higher tv claim', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const forged = jwt.sign(
                { id: user.id, email: user.email, role: user.role, tv: 99 },
                process.env.JWT_SECRET,
                { expiresIn: '7d' }
            );
            const res = await requestApp(app, 'GET', '/api/session-probe', {
                Authorization: `Bearer ${forged}`
            });
            assert.strictEqual(res.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Database unavailable fails closed', async () => {
        const orig = db.prepare.bind(db);
        db.prepare = () => {
            throw new Error('simulated database outage');
        };
        try {
            assert.throws(
                () => assertJwtSessionValid({ id: 1, tv: 0 }),
                (err) => err && err.statusCode === 503
            );
        } finally {
            db.prepare = orig;
        }
    });

    await test('Password-reset protections remain intact', async () => {
        const userId = nextUserId();
        await createUser(userId);
        try {
            const known = await requestApp(app, 'POST', '/api/forgot-password', {}, {
                email: `p0sess_${RUN_ID}_${userId}@test.local`
            });
            const unknown = await requestApp(app, 'POST', '/api/forgot-password', {}, {
                email: `missing_${RUN_ID}@test.local`
            });
            assert.strictEqual(known.status, 200);
            assert.strictEqual(unknown.status, 200);
            assert.strictEqual(known.json.message, GENERIC_FORGOT_MESSAGE);
            assert.strictEqual(unknown.json.message, GENERIC_FORGOT_MESSAGE);
            assert.strictEqual(known.json.token, undefined);

            const resetToken = issueResetToken(userId);
            assert.ok(resetToken.length >= 64);
            const stored = db.prepare(
                'SELECT token_hash FROM password_reset_tokens WHERE user_id = ? ORDER BY id DESC LIMIT 1'
            ).get(userId);
            assert.strictEqual(stored.token_hash, hashToken(resetToken));
            assert.notStrictEqual(stored.token_hash, resetToken);

            const { res } = await resetPasswordHttp(app, userId, 'NewerPass123!');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(findValidResetRow(resetToken), null);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Modular auth middleware also rejects old JWTs', async () => {
        const userId = nextUserId();
        const user = await createUser(userId);
        try {
            const oldJwt = generateJWT(user);
            const before = await requestApp(app, 'GET', '/api/modular-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(before.status, 200);
            revokeAllSessionsForUser(userId);
            const after = await requestApp(app, 'GET', '/api/modular-probe', {
                Authorization: `Bearer ${oldJwt}`
            });
            assert.strictEqual(after.status, 401);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('verifyJWT signature check is unchanged (expired still null)', () => {
        const expired = jwt.sign({ id: 1, role: 'user' }, process.env.JWT_SECRET, { expiresIn: -5 });
        assert.strictEqual(verifyJWT(expired), null);
    });

    console.log(`\nTotal:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
