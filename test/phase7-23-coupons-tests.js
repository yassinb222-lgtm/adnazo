/**
 * Phase 7.23 — Seller coupons tests
 * Run: node test/phase7-23-coupons-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const routes = require('../src/modules/coupons/seller-coupons-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const codes = [];

function nextId() {
    seq += 1;
    return 893000000 + (process.pid % 1000) * 10000 + seq;
}

function test(name, fn) {
    return Promise.resolve().then(fn).then(() => {
        passed += 1;
        console.log(`  ✓ ${name}`);
    }).catch((err) => {
        failed += 1;
        console.log(`  ✗ ${name}: ${err.message}`);
    });
}

function createUser(id, role = 'user') {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(id, `P723 ${RUN_ID}`, `p723_${RUN_ID}_${id}@test.local`, role);
    createdUsers.push(id);
}

function authHeader(id, role = 'user') {
    return {
        Authorization: `Bearer ${generateJWT({
            id, email: `p723_${RUN_ID}_${id}@test.local`, role
        })}`
    };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', routes);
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
                hostname: '127.0.0.1', port, path: reqPath, method, headers: reqHeaders
            }, (res) => {
                let data = '';
                res.on('data', (c) => { data += c; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* ignore */ }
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
    for (const code of codes) {
        try { db.prepare('DELETE FROM seller_coupons WHERE code = ?').run(code); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM seller_coupons WHERE seller_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.23 — Coupons Tests ===\n');
    const app = buildApp();
    const sellerId = nextId();
    const otherId = nextId();
    const adminId = nextId();
    createUser(sellerId);
    createUser(otherId);
    createUser(adminId, 'admin');
    const code = `SAVE${RUN_ID.slice(-8)}`.toUpperCase();
    codes.push(code);
    let couponId;

    await test('unauthenticated create rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/coupons', {}, {
            code, discount_type: 'percentage', discount_value: 10
        });
        assert.strictEqual(res.status, 401);
    });

    await test('create coupon', async () => {
        const res = await requestApp(app, 'POST', '/api/coupons', authHeader(sellerId), {
            code,
            discount_type: 'percentage',
            discount_value: 15,
            seller_id: otherId,
            max_uses: 5
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.seller_id), sellerId);
        assert.strictEqual(res.json.code, code);
        assert.strictEqual(res.json.discount_type, 'percentage');
        assert.strictEqual(res.json.active, true);
        couponId = res.json.id;
    });

    await test('percentage over 100 rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/coupons', authHeader(sellerId), {
            code: `OVER${RUN_ID.slice(-6)}`,
            discount_type: 'percentage',
            discount_value: 150
        });
        assert.strictEqual(res.status, 400);
    });

    await test('duplicate code rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/coupons', authHeader(otherId), {
            code,
            discount_type: 'fixed',
            discount_value: 20
        });
        assert.strictEqual(res.status, 400);
        assert.strictEqual(res.json.error, 'code_already_exists');
    });

    await test('list own coupons', async () => {
        const res = await requestApp(app, 'GET', '/api/coupons', authHeader(sellerId));
        assert.ok(res.json.items.some((c) => c.id === couponId));
        assert.ok(res.json.items.every((c) => Number(c.seller_id) === sellerId));
    });

    await test('ownership isolation and non-owner patch blocked', async () => {
        const list = await requestApp(app, 'GET', '/api/coupons', authHeader(otherId));
        assert.ok(!list.json.items.some((c) => c.id === couponId));
        const patch = await requestApp(app, 'PATCH', `/api/coupons/${couponId}`, authHeader(otherId), {
            active: false
        });
        assert.strictEqual(patch.status, 403);
    });

    await test('owner patch and admin override', async () => {
        const res = await requestApp(app, 'PATCH', `/api/coupons/${couponId}`, authHeader(sellerId), {
            discount_value: 20
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.discount_value, 20);
        const admin = await requestApp(app, 'PATCH', `/api/coupons/${couponId}`, authHeader(adminId, 'admin'), {
            active: true
        });
        assert.strictEqual(admin.status, 200, admin.body);
    });

    await test('validate success is read-only', async () => {
        const before = db.prepare('SELECT used_count FROM seller_coupons WHERE id = ?').get(couponId).used_count;
        const res = await requestApp(app, 'POST', '/api/coupons/validate', authHeader(otherId), { code });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.valid, true);
        const after = db.prepare('SELECT used_count FROM seller_coupons WHERE id = ?').get(couponId).used_count;
        assert.strictEqual(Number(after), Number(before));
    });

    await test('expired disabled and usage limits invalid', async () => {
        db.prepare("UPDATE seller_coupons SET end_date = datetime('now', '-1 day'), active = 1 WHERE id = ?").run(couponId);
        const expired = await requestApp(app, 'POST', '/api/coupons/validate', authHeader(sellerId), { code });
        assert.strictEqual(expired.status, 400);
        assert.strictEqual(expired.json.error, 'coupon_expired');

        db.prepare("UPDATE seller_coupons SET end_date = datetime('now', '+7 day'), active = 0 WHERE id = ?").run(couponId);
        const disabled = await requestApp(app, 'POST', '/api/coupons/validate', authHeader(sellerId), { code });
        assert.strictEqual(disabled.status, 400);
        assert.strictEqual(disabled.json.error, 'coupon_disabled');

        db.prepare("UPDATE seller_coupons SET active = 1, max_uses = 1, used_count = 1 WHERE id = ?").run(couponId);
        const limited = await requestApp(app, 'POST', '/api/coupons/validate', authHeader(sellerId), { code });
        assert.strictEqual(limited.status, 400);
        assert.strictEqual(limited.json.error, 'usage_limit_reached');
    });

    await test('delete own coupon', async () => {
        const blocked = await requestApp(app, 'DELETE', `/api/coupons/${couponId}`, authHeader(otherId));
        assert.strictEqual(blocked.status, 403);
        const res = await requestApp(app, 'DELETE', `/api/coupons/${couponId}`, authHeader(sellerId));
        assert.strictEqual(res.status, 200, res.body);
        const gone = await requestApp(app, 'DELETE', `/api/coupons/${couponId}`, authHeader(sellerId));
        assert.strictEqual(gone.status, 404);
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
