/**
 * P0 — Secure KYC / verification documents.
 * Run: node test/p0-kyc-document-security-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { registerSafeStatic } = require('../src/startup/safe-static');
const verificationDocumentRoutes = require('../src/modules/verification/verification-document-routes');
const mediaRoutes = require('../src/modules/media/media-routes');
const {
    sanitizeKycFilename,
    resolveKycFile,
    isPrivateVerificationKey
} = require('../src/modules/verification/kyc-document-access');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdDocs = [];
const createdFiles = [];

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
    return 918000000 + (process.pid % 1000) * 10000 + userSeq;
}

function createUser(userId, role = 'user') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `P0Kyc ${RUN_ID}`, `p0kyc_${RUN_ID}_${userId}@test.local`, 'test-hash', role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p0kyc_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function columns(table) {
    return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function insertVerificationRequest(userId) {
    const cols = columns('verification_requests');
    const fields = [];
    const values = [];
    if (cols.has('user_id')) {
        fields.push('user_id');
        values.push(userId);
    }
    if (cols.has('advertiser_id')) {
        fields.push('advertiser_id');
        values.push(userId);
    }
    if (cols.has('status')) {
        fields.push('status');
        values.push('pending');
    }
    if (cols.has('verification_type')) {
        fields.push('verification_type');
        values.push('seller');
    }
    if (fields.length === 0) return 1;
    const placeholders = fields.map(() => '?').join(', ');
    const info = db.prepare(
        `INSERT INTO verification_requests (${fields.join(', ')}) VALUES (${placeholders})`
    ).run(...values);
    return info.lastInsertRowid;
}

function insertVerificationDocument(userId, filename) {
    const cols = columns('verification_documents');
    const url = `/uploads/verification/${filename}`;
    const requestId = insertVerificationRequest(userId);
    const fields = [];
    const values = [];
    if (cols.has('user_id')) {
        fields.push('user_id');
        values.push(userId);
    }
    if (cols.has('request_id')) {
        fields.push('request_id');
        values.push(requestId);
    }
    if (cols.has('verification_request_id')) {
        fields.push('verification_request_id');
        values.push(requestId);
    }
    if (cols.has('document_type')) {
        fields.push('document_type');
        values.push('national_id');
    }
    if (cols.has('document_url')) {
        fields.push('document_url');
        values.push(url);
    }
    if (cols.has('file_path')) {
        fields.push('file_path');
        values.push(url);
    }
    if (cols.has('status')) {
        fields.push('status');
        values.push('pending');
    }
    const placeholders = fields.map(() => '?').join(', ');
    const info = db.prepare(
        `INSERT INTO verification_documents (${fields.join(', ')}) VALUES (${placeholders})`
    ).run(...values);
    createdDocs.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function writeKycFile(filename, contents = Buffer.from([0xff, 0xd8, 0xff, 0xd9])) {
    const dir = path.join(__dirname, '..', 'uploads', 'verification');
    fs.mkdirSync(dir, { recursive: true });
    const abs = path.join(dir, filename);
    fs.writeFileSync(abs, contents);
    createdFiles.push(abs);
    return abs;
}

function writePublicAdFile(filename, contents = 'public-ad') {
    const dir = path.join(__dirname, '..', 'uploads', 'ads');
    fs.mkdirSync(dir, { recursive: true });
    const abs = path.join(dir, filename);
    fs.writeFileSync(abs, contents);
    createdFiles.push(abs);
    return abs;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    registerSafeStatic(app, path.join(__dirname, '..'));
    app.use('/api', verificationDocumentRoutes);
    app.use('/api/media', mediaRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const payload = body == null ? null : JSON.stringify(body);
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
                        headers: res.headers,
                        raw
                    }));
                });
            });
            req.on('error', (err) => server.close(() => reject(err)));
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function run() {
    console.log('\nP0 KYC / verification document security\n');
    const app = buildApp();

    const ownerId = nextUserId();
    const otherId = nextUserId();
    const adminId = nextUserId();
    const advertiserId = nextUserId();
    createUser(ownerId, 'user');
    createUser(otherId, 'user');
    createUser(adminId, 'admin');
    createUser(advertiserId, 'advertiser');

    const kycName = `national_id_${RUN_ID}.jpg`;
    const otherName = `passport_${RUN_ID}.jpg`;
    writeKycFile(kycName);
    writeKycFile(otherName);
    const ownerDocId = insertVerificationDocument(ownerId, kycName);
    const otherDocId = insertVerificationDocument(otherId, otherName);
    const publicAd = `p0kyc-ad-${RUN_ID}.txt`;
    writePublicAdFile(publicAd);

    await test('Test 1 — unauthenticated KYC download → 401', async () => {
        const res = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`);
        assert.strictEqual(res.status, 401, res.body);
    });

    await test('Test 2 — normal user cannot read another user’s KYC → 403', async () => {
        const res = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`, authHeader(otherId));
        assert.strictEqual(res.status, 403, res.body);
        assert.ok(!res.body.toLowerCase().includes('uploads'));
        assert.ok(!res.body.includes(path.join('uploads', 'verification')));
    });

    await test('Test 3 — arbitrary document ID is not an IDOR', async () => {
        const res = await requestApp(
            app,
            'GET',
            `/api/verification/documents/${ownerDocId}?user_id=${ownerId}&owner_id=${ownerId}`,
            authHeader(otherId)
        );
        assert.ok(res.status === 403 || res.status === 404, res.body);
        const missing = await requestApp(app, 'GET', '/api/verification/documents/999999991', authHeader(otherId));
        assert.ok(missing.status === 403 || missing.status === 404, missing.body);
        assert.strictEqual(otherDocId !== ownerDocId, true);
    });

    await test('Test 4 — authorized admin can access KYC', async () => {
        const res = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`, authHeader(adminId, 'admin'));
        assert.ok(res.status === 200, res.body);
        assert.ok(res.raw.length > 0);
        assert.ok(String(res.headers['content-disposition'] || '').toLowerCase().includes('attachment'));
    });

    await test('Test 5 — unauthorized role is denied', async () => {
        const res = await requestApp(
            app,
            'GET',
            `/api/verification/documents/${kycName}`,
            authHeader(advertiserId, 'advertiser')
        );
        assert.strictEqual(res.status, 403, res.body);
        const staleAdmin = tokenFor(otherId, 'admin');
        const forged = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`, {
            Authorization: `Bearer ${staleAdmin}`
        });
        assert.strictEqual(forged.status, 403, forged.body);
    });

    await test('Test 6 — direct /uploads/verification URL is not public', async () => {
        const res = await requestApp(app, 'GET', `/uploads/verification/${kycName}`);
        assert.notStrictEqual(res.status, 200);
        assert.ok(res.status === 401 || res.status === 403 || res.status === 404, res.body);
        const media = await requestApp(app, 'GET', `/api/media/download/${encodeURIComponent(`verification/${kycName}`)}`);
        assert.notStrictEqual(media.status, 200);
        assert.strictEqual(media.status, 401, media.body);
    });

    await test('Test 7 — path traversal is rejected', async () => {
        const api = await requestApp(
            app,
            'GET',
            `/api/verification/documents/${encodeURIComponent('../' + publicAd)}`,
            authHeader(adminId, 'admin')
        );
        assert.ok(api.status === 400 || api.status === 403 || api.status === 404, api.body);
        assert.ok(!api.body.toLowerCase().includes('server.js'));
        const traversal = await requestApp(
            app,
            'GET',
            `/uploads/verification/${encodeURIComponent('../ads/' + publicAd)}`
        );
        assert.notStrictEqual(traversal.status, 200);
        assert.strictEqual(sanitizeKycFilename('../secret.jpg'), null);
        assert.strictEqual(sanitizeKycFilename('..\\secret.jpg'), null);
        assert.strictEqual(resolveKycFile('../' + publicAd), null);
        assert.strictEqual(isPrivateVerificationKey(`verification/${kycName}`), true);
        assert.strictEqual(isPrivateVerificationKey(`ads/${publicAd}`), false);
    });

    await test('Test 8 — KYC response has private/no-store headers', async () => {
        const res = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`, authHeader(ownerId));
        assert.ok(res.status === 200, res.body);
        const cache = String(res.headers['cache-control'] || '').toLowerCase();
        assert.ok(cache.includes('private'), cache);
        assert.ok(cache.includes('no-store'), cache);
        assert.strictEqual(String(res.headers['x-content-type-options'] || '').toLowerCase(), 'nosniff');
        assert.ok(String(res.headers['content-disposition'] || '').toLowerCase().includes('attachment'));
        assert.ok(String(res.headers['content-type'] || '').toLowerCase().includes('image/jpeg'));
    });

    await test('Test 9 — public advertisement media remains accessible', async () => {
        const res = await requestApp(app, 'GET', `/uploads/ads/${publicAd}`);
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.body.includes('public-ad'));
    });

    await test('Test 10 — missing KYC document is a safe 404', async () => {
        const missingName = `missing_${RUN_ID}.jpg`;
        const res = await requestApp(app, 'GET', `/api/verification/documents/${missingName}`, authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 404, res.body);
        assert.ok(!res.body.includes(path.join(__dirname, '..')));
        assert.ok(!res.body.toLowerCase().includes('enoent'));
        assert.ok(!JSON.stringify(res.json || {}).includes('verification\\'));
    });

    await test('Owner can download their own KYC document', async () => {
        const res = await requestApp(app, 'GET', `/api/verification/documents/${kycName}`, authHeader(ownerId));
        assert.strictEqual(res.status, 200, res.body);
    });

    for (const abs of createdFiles) {
        try { fs.unlinkSync(abs); } catch (_) { /* ignore */ }
    }
    for (const id of createdDocs) {
        try { db.prepare('DELETE FROM verification_documents WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }

    console.log(`\nP0 KYC results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
