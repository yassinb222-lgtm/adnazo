/**
 * Phase A — Security & Trust Blockers Regression Tests
 * Run: node test/phase-a-security-tests.js
 */
const assert = require('assert');
const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase-a-test-secret-minimum-32-chars';
process.env.REDIS_DISABLED = 'true';
process.env.NODE_ENV = 'test';

const pool = require('../db');
const { db } = pool;
const { resolvePublicRegistrationRole, PRIVILEGED_ROLES } = require('../src/modules/auth/registration-policy');
const { toPublicUser, SENSITIVE_USER_FIELDS } = require('../src/modules/auth/user-dto');
const { requireRole, auth } = require('../src/middleware/legacy-auth');
const { revokeToken, checkRevoked } = require('../src/middleware/security');
const { generateAuthToken } = require('../src/modules/auth/auth-helpers');
const chatSocket = require('../src/chat/chat-socket');

const results = { total: 0, passed: 0, failed: 0 };

function test(name, fn) {
    results.total++;
    return Promise.resolve()
        .then(() => fn())
        .then(() => {
            results.passed++;
            console.log(`  ✅ ${name}`);
        })
        .catch((err) => {
            results.failed++;
            console.log(`  ❌ ${name}: ${err.message}`);
        });
}

function mockRes() {
    let statusCode = 200;
    return {
        status(code) {
            statusCode = code;
            return {
                json(body) {
                    return { status: statusCode, body };
                }
            };
        },
        get statusCode() { return statusCode; }
    };
}

async function runMiddleware(middleware, req) {
    return new Promise((resolve, reject) => {
        const res = {
            statusCode: 200,
            body: null,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                this.body = payload;
                resolve({ status: this.statusCode, body: payload });
            }
        };
        middleware(req, res, () => resolve({ status: 200, body: null, next: true }));
    });
}

function startTestServer() {
    const app = express();
    app.use(express.json());
    app.use(require('../src/middleware/security').checkRevoked);
    app.use('/api', require('../src/modules/auth/auth-routes'));
    app.use('/api', require('../security-platform'));
    return new Promise((resolve) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({
                baseUrl: `http://127.0.0.1:${port}`,
                close: () => new Promise((r) => server.close(r))
            });
        });
    });
}

function httpRequest(baseUrl, path, { method = 'GET', body = null, token = null } = {}) {
    return new Promise((resolve, reject) => {
        const url = new URL(baseUrl + path);
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname,
            method,
            headers: { 'Content-Type': 'application/json' }
        };
        if (token) options.headers.Authorization = `Bearer ${token}`;
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (c) => { data += c; });
            res.on('end', () => {
                let json = null;
                try { json = JSON.parse(data); } catch (_) {}
                resolve({ status: res.statusCode, body: json, raw: data });
            });
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function ensureTestUser(email, role = 'user', password = 'TestPass123!') {
    const hash = await bcrypt.hash(password, 4);
    await pool.query('DELETE FROM users WHERE email = $1', [email]);
    const result = await pool.query(
        'INSERT INTO users (full_name, email, password, role, language) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        ['Phase A Test', email, hash, role, 'en']
    );
    return { id: result.rows[0].id, email, password, role };
}

async function runAll() {
    console.log('\n🔒 Phase A Security Regression Tests\n');

    // ── Registration policy ──
    await test('resolvePublicRegistrationRole defaults to user', () => {
        assert.strictEqual(resolvePublicRegistrationRole(undefined).role, 'user');
    });

    await test('resolvePublicRegistrationRole allows advertiser', () => {
        assert.strictEqual(resolvePublicRegistrationRole('advertiser').role, 'advertiser');
    });

    for (const role of ['admin', 'superadmin', 'moderator', 'system']) {
        await test(`resolvePublicRegistrationRole rejects ${role}`, () => {
            const result = resolvePublicRegistrationRole(role);
            assert.strictEqual(result.ok, false);
        });
    }

    // ── User DTO ──
    await test('toPublicUser strips password fields', () => {
        const safe = toPublicUser({ id: 1, email: 'a@b.com', password: 'hash', role: 'user' });
        assert.strictEqual(safe.password, undefined);
        assert.strictEqual(safe.email, 'a@b.com');
    });

    await test('toPublicUser strips password_hash', () => {
        const safe = toPublicUser({ id: 1, password_hash: 'abc' });
        assert.strictEqual(safe.password_hash, undefined);
    });

    // ── requireRole ──
    await test('requireRole allows matching user role', async () => {
        const mw = requireRole('user');
        const result = await runMiddleware(mw, { user: { role: 'user' } });
        assert.strictEqual(result.next, true);
    });

    await test('requireRole allows advertiser for advertiser route', async () => {
        const mw = requireRole('advertiser');
        const result = await runMiddleware(mw, { user: { role: 'advertiser' } });
        assert.strictEqual(result.next, true);
    });

    await test('requireRole allows admin for admin route', async () => {
        const { db } = require('../db');
        const adminId = 914800001;
        try {
            db.prepare(
                `INSERT INTO users (id, full_name, email, password, role) VALUES (?, ?, ?, 'x', 'admin')`
            ).run(adminId, 'phase-a admin', `phasea_admin_${adminId}@test.local`);
        } catch (_) { /* reused */ }
        const mw = requireRole('admin');
        const result = await runMiddleware(mw, { user: { id: adminId, role: 'user' } });
        assert.strictEqual(result.next, true);
    });

    await test('requireRole rejects stale admin JWT when live role is user', async () => {
        const { db } = require('../db');
        const userId = 914800002;
        try {
            db.prepare(
                `INSERT INTO users (id, full_name, email, password, role) VALUES (?, ?, ?, 'x', 'user')`
            ).run(userId, 'phase-a user', `phasea_user_${userId}@test.local`);
        } catch (_) {
            db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(userId);
        }
        const mw = requireRole('admin');
        const result = await runMiddleware(mw, { user: { id: userId, role: 'admin' } });
        assert.strictEqual(result.status, 403);
    });

    await test('requireRole rejects user for admin route (403)', async () => {
        const mw = requireRole('admin');
        const result = await runMiddleware(mw, { user: { role: 'user' } });
        assert.strictEqual(result.status, 403);
    });

    await test('requireRole rejects unauthenticated (401)', async () => {
        const mw = requireRole('admin');
        const result = await runMiddleware(mw, {});
        assert.strictEqual(result.status, 401);
    });

    await test('requireRole rejects advertiser for admin route (403)', async () => {
        const mw = requireRole('admin');
        const result = await runMiddleware(mw, { user: { role: 'advertiser' } });
        assert.strictEqual(result.status, 403);
    });

    // ── JWT logout revocation ──
    await test('logout revokes JWT — subsequent request fails checkRevoked', async () => {
        const token = generateAuthToken({ id: 99, email: 'revoke@test.com', role: 'user' });
        await revokeToken(token);
        const req = { headers: { authorization: `Bearer ${token}` } };
        const result = await runMiddleware(checkRevoked, req);
        assert.strictEqual(result.status, 401);
        assert.match(result.body.message, /revoked/i);
    });

    await test('non-revoked JWT passes checkRevoked', async () => {
        const token = generateAuthToken({ id: 100, email: 'valid@test.com', role: 'user' });
        const req = { headers: { authorization: `Bearer ${token}` } };
        const result = await runMiddleware(checkRevoked, req);
        assert.strictEqual(result.next, true);
    });

    // ── Socket authentication ──
    await test('authenticateSocket rejects missing token', async () => {
        let errMsg = null;
        await new Promise((resolve) => {
            chatSocket.authenticateSocket({ handshake: { auth: {}, headers: {} } }, (err) => {
                errMsg = err && err.message;
                resolve();
            });
        });
        assert.strictEqual(errMsg, 'Unauthorized');
    });

    await test('authenticateSocket rejects invalid token', async () => {
        let errMsg = null;
        await new Promise((resolve) => {
            chatSocket.authenticateSocket({
                handshake: { auth: { token: 'bad.token.here' }, headers: {} }
            }, (err) => {
                errMsg = err && err.message;
                resolve();
            });
        });
        assert.strictEqual(errMsg, 'Unauthorized');
    });

    await test('authenticateSocket accepts valid token and sets userId from JWT', async () => {
        const userId = 942999001;
        try {
            db.prepare(
                `INSERT OR IGNORE INTO users (id, full_name, email, password, role, token_version)
                 VALUES (?, 'PhaseA Socket', 'phasea-socket@test.local', 'test-hash', 'user', 0)`
            ).run(userId);
        } catch (_) {
            db.prepare(
                `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
                 VALUES (?, 'PhaseA Socket', 'phasea-socket@test.local', 'test-hash', 'user')`
            ).run(userId);
        }
        const token = generateAuthToken({ id: userId, email: 'phasea-socket@test.local', role: 'user' });
        let socket = { handshake: { auth: { token }, headers: {} } };
        await new Promise((resolve, reject) => {
            chatSocket.authenticateSocket(socket, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
        assert.strictEqual(socket.userId, userId);
    });

    // ── HTTP integration (auth + security platform) ──
    const server = await startTestServer();
    try {
        const uniqueEmail = `phasea-${Date.now()}@test.com`;

        await test('registration succeeds for normal user', async () => {
            const res = await httpRequest(server.baseUrl, '/api/register', {
                method: 'POST',
                body: { full_name: 'Normal', email: uniqueEmail, password: 'SecurePass123!' }
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.user);
        });

        await test('registration does not return password hash', async () => {
            const res = await httpRequest(server.baseUrl, '/api/register', {
                method: 'POST',
                body: { full_name: 'NoHash', email: `nohash-${Date.now()}@test.com`, password: 'SecurePass123!' }
            });
            assert.strictEqual(res.status, 201);
            for (const field of SENSITIVE_USER_FIELDS) {
                assert.strictEqual(res.body.user[field], undefined, `leaked ${field}`);
            }
            assert.strictEqual(res.body.user.password, undefined);
        });

        await test('registration with role=admin cannot create admin', async () => {
            const email = `admin-inject-${Date.now()}@test.com`;
            const res = await httpRequest(server.baseUrl, '/api/register', {
                method: 'POST',
                body: { full_name: 'Hacker', email, password: 'SecurePass123!', role: 'admin' }
            });
            assert.strictEqual(res.status, 400);
            const row = await pool.query('SELECT role FROM users WHERE email = $1', [email]);
            assert.strictEqual(row.rows.length, 0);
        });

        await test('registration with role=superadmin is rejected', async () => {
            const email = `super-${Date.now()}@test.com`;
            const res = await httpRequest(server.baseUrl, '/api/register', {
                method: 'POST',
                body: { full_name: 'Hacker', email, password: 'SecurePass123!', role: 'superadmin' }
            });
            assert.strictEqual(res.status, 400);
        });

        await test('registration allows advertiser role', async () => {
            const email = `adv-${Date.now()}@test.com`;
            const res = await httpRequest(server.baseUrl, '/api/register', {
                method: 'POST',
                body: { full_name: 'Advertiser', email, password: 'SecurePass123!', role: 'advertiser' }
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.body.user.role, 'advertiser');
        });

        await test('login uses generic error for unknown email', async () => {
            const res = await httpRequest(server.baseUrl, '/api/login', {
                method: 'POST',
                body: { email: 'nonexistent@test.com', password: 'wrong' }
            });
            assert.strictEqual(res.status, 401);
            assert.strictEqual(res.body.message, 'Invalid email or password');
        });

        await test('login uses generic error for wrong password', async () => {
            const res = await httpRequest(server.baseUrl, '/api/login', {
                method: 'POST',
                body: { email: uniqueEmail, password: 'WrongPassword!' }
            });
            assert.strictEqual(res.status, 401);
            assert.strictEqual(res.body.message, 'Invalid email or password');
        });

        await test('login + logout revokes token', async () => {
            const loginRes = await httpRequest(server.baseUrl, '/api/login', {
                method: 'POST',
                body: { email: uniqueEmail, password: 'SecurePass123!' }
            });
            assert.strictEqual(loginRes.status, 200);
            const token = loginRes.body.token;

            const logoutRes = await httpRequest(server.baseUrl, '/api/logout', {
                method: 'POST',
                token
            });
            assert.strictEqual(logoutRes.status, 200);

            const req = { headers: { authorization: `Bearer ${token}` } };
            const revoked = await runMiddleware(checkRevoked, req);
            assert.strictEqual(revoked.status, 401);
        });

        await test('unauthenticated security token issue returns 401', async () => {
            const res = await httpRequest(server.baseUrl, '/api/security/token/issue', {
                method: 'POST',
                body: { user_id: 1 }
            });
            assert.strictEqual(res.status, 401);
        });

        const user = await ensureTestUser(`sec-user-${Date.now()}@test.com`, 'user');
        const admin = await ensureTestUser(`sec-admin-${Date.now()}@test.com`, 'admin');
        const userToken = generateAuthToken({ id: user.id, email: user.email, role: 'user' });
        const adminToken = generateAuthToken({ id: admin.id, email: admin.email, role: 'admin' });

        await test('normal user cannot access security dashboard (403)', async () => {
            const res = await httpRequest(server.baseUrl, '/api/security/dashboard', { token: userToken });
            assert.strictEqual(res.status, 403);
        });

        await test('admin can access security dashboard', async () => {
            const res = await httpRequest(server.baseUrl, '/api/security/dashboard', { token: adminToken });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
        });

        await test('normal user cannot issue security tokens (403)', async () => {
            const res = await httpRequest(server.baseUrl, '/api/security/token/issue', {
                method: 'POST',
                token: userToken,
                body: { user_id: user.id }
            });
            assert.strictEqual(res.status, 403);
        });

        await test('admin can issue security tokens', async () => {
            const res = await httpRequest(server.baseUrl, '/api/security/token/issue', {
                method: 'POST',
                token: adminToken,
                body: { user_id: user.id }
            });
            assert.strictEqual(res.status, 201);
            assert.ok(res.body.data.token);
        });
    } finally {
        await server.close();
    }

    // ── Mobile API platform ──
    await test('mobile platform rejects device list without auth', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api', require('../mobile-api-platform'));
        const server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const { port } = server.address();
        try {
            const res = await httpRequest(`http://127.0.0.1:${port}`, '/api/v1/mobile/devices');
            assert.strictEqual(res.status, 401);
        } finally {
            await new Promise((r) => server.close(r));
        }
    });

    await test('mobile platform auth login rejects user_id-only impersonation', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api', require('../mobile-api-platform'));
        const server = await new Promise((resolve) => {
            const s = app.listen(0, '127.0.0.1', () => resolve(s));
        });
        const { port } = server.address();
        try {
            const res = await httpRequest(`http://127.0.0.1:${port}`, '/api/v1/mobile/auth/login', {
                method: 'POST',
                body: { user_id: 999 }
            });
            assert.strictEqual(res.status, 400);
        } finally {
            await new Promise((r) => server.close(r));
        }
    });

    console.log('\n' + '='.repeat(60));
    console.log('📊 PHASE A SECURITY TESTS SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
    process.exit(results.failed > 0 ? 1 : 0);
}

runAll().catch((err) => {
    console.error(err);
    process.exit(1);
});
