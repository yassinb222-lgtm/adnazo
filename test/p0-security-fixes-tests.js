/**
 * P0 security & production-readiness regression tests.
 * Run: node test/p0-security-fixes-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STORAGE_PROVIDER = 'local';
process.env.LOCAL_STORAGE_PATH = path.join(__dirname, '..', 'uploads', 'p0-test-media');
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { requireCurrentAdmin, isCurrentAdmin, loadUserRole } = require('../src/middleware/require-current-admin');
const { requireRole } = require('../src/middleware/legacy-auth');
const { revokeToken, checkRevoked } = require('../src/middleware/security');
const {
    GENERIC_FORGOT_MESSAGE,
    issueResetToken,
    hashToken,
    findValidResetRow,
    ensurePasswordResetTable
} = require('../src/modules/auth/password-reset');

const adsRoutes = require('../src/modules/ads/ads-management-routes');
const moderationRoutes = require('../src/modules/moderation/moderation-routes');
const authRoutes = require('../src/modules/auth/auth-routes');
const mediaRoutes = require('../src/modules/media/media-routes');
const adminRoutes = require('../src/modules/admin/admin-routes');
const monitoringRoutes = require('../src/modules/monitoring/monitoring-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];
const createdReports = [];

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
    return 913000000 + (process.pid % 1000) * 10000 + userSeq;
}

function createUser(userId, role = 'user', passwordHash = 'test-hash') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `P0 ${RUN_ID}`, `p0_${RUN_ID}_${userId}@test.local`, passwordHash, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p0_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function ensureFreePlan() {
    try { db.exec('ALTER TABLE subscription_plans ADD COLUMN max_ads INTEGER DEFAULT 100'); } catch (_) { /* exists */ }
    try {
        db.prepare(
            `INSERT OR IGNORE INTO subscription_plans (name, price, max_ads, is_active)
             VALUES ('Free', 0, 100, 1)`
        ).run();
        db.prepare(`UPDATE subscription_plans SET max_ads = 100 WHERE name = 'Free' AND (max_ads IS NULL OR max_ads = 0)`).run();
    } catch (_) { /* schema variance */ }
}

function ensureStatusColumn() {
    try { db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'active'"); } catch (_) { /* exists */ }
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use(checkRevoked);
    app.use('/api', authRoutes);
    app.use('/api', adsRoutes);
    app.use('/api', moderationRoutes);
    app.use('/api', adminRoutes);
    app.use('/api', monitoringRoutes);
    app.use('/api/media', mediaRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const isBuffer = Buffer.isBuffer(body);
            const payload = body == null ? null : (isBuffer ? body : JSON.stringify(body));
            const reqHeaders = { ...headers };
            if (payload && !reqHeaders['Content-Type'] && !isBuffer) {
                reqHeaders['Content-Type'] = 'application/json';
            }
            if (payload) reqHeaders['Content-Length'] = Buffer.byteLength(payload);
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: reqHeaders
            }, (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    const raw = Buffer.concat(chunks);
                    const text = raw.toString('utf8');
                    let json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
                    server.close(() => resolve({
                        status: res.statusCode,
                        body: text,
                        json,
                        headers: res.headers
                    }));
                });
            });
            req.on('error', (err) => server.close(() => reject(err)));
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function jpegMultipart(filename = 'ok.jpg') {
    const boundary = '----p0boundary';
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 0x00, 0x01, 0x02, 0x03]);
    const body = Buffer.concat([
        Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/jpeg\r\n\r\n`
        ),
        jpeg,
        Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);
    return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

async function run() {
    console.log('\nP0 security fixes\n');
    ensurePasswordResetTable();
    ensureFreePlan();
    ensureStatusColumn();
    const app = buildApp();

    const ownerId = nextUserId();
    const otherId = nextUserId();
    const adminId = nextUserId();
    const hashed = await bcrypt.hash('OldPass123!', 10);
    createUser(ownerId, 'user', hashed);
    createUser(otherId, 'user', hashed);
    createUser(adminId, 'admin', hashed);

    await test('P0-1 unauthenticated POST /api/create-ad returns 401', async () => {
        const res = await requestApp(app, 'POST', '/api/create-ad', {}, {
            title: 'Unauth',
            status: 'active'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('P0-1 missing title returns 400', async () => {
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(ownerId), {
            description: 'no title',
            status: 'active'
        });
        assert.strictEqual(res.status, 400);
    });

    await test('P0-1 authenticated create-ad ignores client status and persists pending_review', async () => {
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(ownerId), {
            advertiser_id: otherId,
            title: `P0 create ${RUN_ID}`,
            description: 'create-ad',
            status: 'active'
        });
        assert.ok(res.status < 400, `create-ad failed: ${res.status} ${res.body}`);
        assert.strictEqual(res.json.status, 'pending_review');
        assert.strictEqual(Number(res.json.advertiser_id), ownerId);
        createdAds.push(res.json.id);
        const row = db.prepare('SELECT status, advertiser_id FROM ads WHERE id = ?').get(res.json.id);
        assert.strictEqual(row.status, 'pending_review');
        assert.strictEqual(Number(row.advertiser_id), ownerId);
    });

    await test('P0-1 advertiser create rejects privileged client status', async () => {
        const res = await requestApp(app, 'POST', '/api/advertiser/ads', authHeader(ownerId), {
            title: `P0 adv ${RUN_ID}`,
            status: 'approved'
        });
        assert.ok(res.status === 201 || res.status === 200, res.body);
        assert.strictEqual(res.json.status, 'pending_review');
        createdAds.push(res.json.id);
    });

    await test('P0-1 update-ad rejects client active status', async () => {
        const created = await requestApp(app, 'POST', '/api/ads', authHeader(ownerId), {
            title: `P0 upd ${RUN_ID}`
        });
        createdAds.push(created.json.id);
        const res = await requestApp(app, 'PUT', `/api/update-ad/${created.json.id}`, authHeader(ownerId), {
            title: `P0 upd ${RUN_ID}`,
            status: 'active'
        });
        assert.strictEqual(res.status, 400);
        const row = db.prepare('SELECT status FROM ads WHERE id = ?').get(created.json.id);
        assert.strictEqual(row.status, 'pending_review');
    });

    await test('P0-2 unauthenticated POST /api/reports returns 401', async () => {
        const res = await requestApp(app, 'POST', '/api/reports', {}, {
            ad_id: 1,
            report_type: 'spam'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('P0-2 invalid report_type returns 400', async () => {
        const res = await requestApp(app, 'POST', '/api/reports', authHeader(ownerId), {
            ad_id: 1,
            report_type: 'not-a-reason'
        });
        assert.strictEqual(res.status, 400);
    });

    await test('P0-2 authenticated report succeeds and accepts reason alias', async () => {
        const ad = createdAds[0] || 1;
        const res = await requestApp(app, 'POST', '/api/reports', authHeader(otherId), {
            ad_id: ad,
            reason: 'spam',
            details: '<script>alert(1)</script> phishing'
        });
        assert.strictEqual(res.status, 201, res.body);
        createdReports.push(res.json.reportId);
        const row = db.prepare('SELECT user_id, details FROM user_reports WHERE id = ?').get(res.json.reportId);
        assert.strictEqual(Number(row.user_id), otherId);
        assert.ok(!String(row.details).includes('<script>'));
    });

    await test('P0-2 repeated report is rejected', async () => {
        const ad = createdAds[0] || 1;
        const res = await requestApp(app, 'POST', '/api/reports', authHeader(otherId), {
            ad_id: ad,
            report_type: 'spam'
        });
        assert.strictEqual(res.status, 429);
    });

    await test('P0-2 non-admin cannot patch report status', async () => {
        const res = await requestApp(app, 'PATCH', `/api/reports/${createdReports[0]}/status`, authHeader(ownerId), {
            status: 'resolved'
        });
        assert.strictEqual(res.status, 403);
    });

    await test('P0-3 forgot-password does not enumerate accounts', async () => {
        const known = await requestApp(app, 'POST', '/api/forgot-password', {}, {
            email: `p0_${RUN_ID}_${ownerId}@test.local`
        });
        const unknown = await requestApp(app, 'POST', '/api/forgot-password', {}, {
            email: `missing_${RUN_ID}@test.local`
        });
        assert.strictEqual(known.status, 200);
        assert.strictEqual(unknown.status, 200);
        assert.strictEqual(known.json.message, GENERIC_FORGOT_MESSAGE);
        assert.strictEqual(unknown.json.message, GENERIC_FORGOT_MESSAGE);
        assert.strictEqual(known.json.token, undefined);
        assert.ok(!JSON.stringify(known.json).includes('token_hash'));
    });

    await test('P0-3 invalid email format returns 400', async () => {
        const res = await requestApp(app, 'POST', '/api/forgot-password', {}, { email: 'not-an-email' });
        assert.strictEqual(res.status, 400);
    });

    await test('P0-3 reset lifecycle: expire, reuse, success, single-use', async () => {
        const token = issueResetToken(ownerId);
        assert.ok(token.length >= 64);
        assert.ok(findValidResetRow(token));
        assert.strictEqual(findValidResetRow('deadbeef'), null);

        const weak = await requestApp(app, 'POST', '/api/reset-password', {}, {
            token,
            password: 'weak'
        });
        assert.strictEqual(weak.status, 400);
        assert.ok(findValidResetRow(token), 'weak password must not consume token');

        const ok = await requestApp(app, 'POST', '/api/reset-password', {}, {
            token,
            password: 'NewPass123!'
        });
        assert.strictEqual(ok.status, 200, ok.body);
        assert.ok(!JSON.stringify(ok.json).toLowerCase().includes('newpass'));
        assert.strictEqual(findValidResetRow(token), null);

        const reuse = await requestApp(app, 'POST', '/api/reset-password', {}, {
            token,
            password: 'NewerPass123!'
        });
        assert.strictEqual(reuse.status, 400);

        const stored = db.prepare('SELECT password FROM users WHERE id = ?').get(ownerId);
        assert.ok(await bcrypt.compare('NewPass123!', stored.password));
        assert.ok(!(await bcrypt.compare('OldPass123!', stored.password)));
        const hashRow = db.prepare(
            'SELECT token_hash FROM password_reset_tokens WHERE user_id = ? ORDER BY id DESC LIMIT 1'
        ).get(ownerId);
        assert.strictEqual(hashRow.token_hash, hashToken(token));
    });

    await test('P0-4 .gitignore covers .env.jwt', () => {
        const gi = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8');
        assert.ok(gi.includes('.env.jwt') || gi.includes('.env.*'));
    });

    await test('P0-5 unauthenticated media upload returns 401', async () => {
        const part = jpegMultipart();
        const res = await requestApp(app, 'POST', '/api/media/upload', {
            'Content-Type': part.contentType
        }, part.body);
        assert.strictEqual(res.status, 401);
    });

    await test('P0-5 executable upload is rejected', async () => {
        const part = jpegMultipart('malware.exe');
        const res = await requestApp(app, 'POST', '/api/media/upload', {
            ...authHeader(ownerId),
            'Content-Type': part.contentType
        }, part.body);
        assert.ok(res.status === 400, `expected 400 got ${res.status} ${res.body}`);
    });

    await test('P0-5 authenticated jpeg upload succeeds', async () => {
        const part = jpegMultipart('safe.jpg');
        const res = await requestApp(app, 'POST', '/api/media/upload', {
            ...authHeader(ownerId),
            'Content-Type': part.contentType
        }, part.body);
        assert.ok(res.status === 201 || res.status === 200, res.body);
        assert.ok(res.json.key);
        assert.ok(!String(res.json.key).includes('..'));
    });

    await test('P0-6 live admin passes, user is forbidden', async () => {
        const admin = await requestApp(app, 'GET', '/api/admin/users', authHeader(adminId, 'admin'));
        const user = await requestApp(app, 'GET', '/api/admin/users', authHeader(ownerId));
        assert.strictEqual(admin.status, 200, admin.body);
        assert.strictEqual(user.status, 403);
    });

    await test('P0-6 downgraded admin JWT is rejected', async () => {
        const staleId = nextUserId();
        createUser(staleId, 'admin');
        const staleJwt = tokenFor(staleId, 'admin');
        db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(staleId);
        assert.strictEqual(isCurrentAdmin(staleId), false);
        const res = await requestApp(app, 'GET', '/api/monitoring', {
            Authorization: `Bearer ${staleJwt}`
        });
        assert.strictEqual(res.status, 403);
        const adminRes = await requestApp(app, 'GET', '/api/admin/users', {
            Authorization: `Bearer ${staleJwt}`
        });
        assert.strictEqual(adminRes.status, 403);
    });

    await test('P0-6 suspended admin is rejected', async () => {
        const susId = nextUserId();
        createUser(susId, 'admin');
        db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(susId);
        assert.strictEqual(loadUserRole(susId), null);
        const res = await requestApp(app, 'GET', '/api/admin/users', authHeader(susId, 'admin'));
        assert.strictEqual(res.status, 403);
    });

    await test('P0-6 deleted admin is rejected', async () => {
        const delId = nextUserId();
        createUser(delId, 'admin');
        const header = authHeader(delId, 'admin');
        db.prepare('DELETE FROM users WHERE id = ?').run(delId);
        const res = await requestApp(app, 'GET', '/api/admin/users', header);
        assert.strictEqual(res.status, 403);
    });

    await test('P0-6 revoked token is rejected', async () => {
        const token = tokenFor(adminId, 'admin');
        await revokeToken(token);
        const res = await requestApp(app, 'GET', '/api/admin/users', {
            Authorization: `Bearer ${token}`
        });
        assert.strictEqual(res.status, 401);
    });

    await test('P0-6 expired token is rejected', async () => {
        const expired = jwt.sign(
            { id: adminId, role: 'admin' },
            process.env.JWT_SECRET,
            { expiresIn: '-10s', issuer: 'adsmarket', audience: 'adsmarket-web' }
        );
        const res = await requestApp(app, 'GET', '/api/admin/users', {
            Authorization: `Bearer ${expired}`
        });
        assert.strictEqual(res.status, 401);
    });

    await test('P0-6 requireRole(admin) uses live DB', async () => {
        const mw = requireRole('admin');
        const req = { user: { id: ownerId, role: 'admin' } };
        let status = 0;
        mw(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
        assert.strictEqual(status, 403);
        const adminReq = { user: { id: adminId, role: 'user' } };
        let nextCalled = false;
        mw(adminReq, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
        assert.strictEqual(nextCalled, true);
        assert.strictEqual(adminReq.user.role, 'admin');
    });

    await test('P0-7 backup retention default is 30 days', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'infrastructure', 'backup-service.js'), 'utf8');
        const orch = fs.readFileSync(path.join(__dirname, '..', 'src', 'production', 'backup-orchestrator.js'), 'utf8');
        assert.ok(src.includes('BACKUP_RETENTION_DAYS || "30"'));
        assert.ok(orch.includes("BACKUP_RETENTION_DAYS || '30'"));
    });

    for (const id of createdReports) {
        try { db.prepare('DELETE FROM user_reports WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(id); } catch (_) { /* ignore */ }
    }

    console.log(`\nP0 results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
