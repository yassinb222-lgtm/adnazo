/**
 * P0 fail-closed advertisement creation limits.
 * Run: node test/p0-ad-limits-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';

const pool = require('../db');
const { db } = pool;
const { generateJWT } = require('../src/security');
const {
    checkAdLimit,
    UNAVAILABLE_MESSAGE
} = require('../src/utils/subscription-helpers');
const adsRoutes = require('../src/modules/ads/ads-management-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];
const createdPlans = [];
const createdSubs = [];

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
    return 914000000 + (process.pid % 1000) * 10000 + userSeq;
}

function columns(table) {
    return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function createUser(userId) {
    try { db.prepare('DELETE FROM ads WHERE advertiser_id = ?').run(userId); } catch (_) { /* ignore */ }
    try { db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
    try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `P0Limit ${RUN_ID}`, `p0limit_${RUN_ID}_${userId}@test.local`, 'test-hash', 'user');
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p0limit_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function insertPlan(maxAds, nameSuffix = '') {
    const name = `P0Limit ${RUN_ID} ${nameSuffix || maxAds}`.slice(0, 80);
    const cols = columns('subscription_plans');
    const fields = ['name', 'price', 'max_ads'];
    const values = [name, 1, maxAds];
    if (cols.has('is_active')) {
        fields.push('is_active');
        values.push(1);
    }
    const placeholders = fields.map(() => '?').join(', ');
    const info = db.prepare(
        `INSERT INTO subscription_plans (${fields.join(', ')}) VALUES (${placeholders})`
    ).run(...values);
    createdPlans.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function insertSubscription(userId, planId, status = 'active') {
    const cols = columns('subscriptions');
    const fields = ['user_id', 'plan_id', 'status'];
    const values = [userId, planId, status];
    if (cols.has('start_date')) {
        fields.push('start_date');
        values.push(db.prepare("SELECT datetime('now') AS d").get().d);
    }
    if (cols.has('end_date')) {
        fields.push('end_date');
        values.push(db.prepare("SELECT datetime('now', '+30 days') AS d").get().d);
    }
    if (cols.has('created_at')) {
        fields.push('created_at');
        values.push(db.prepare("SELECT datetime('now') AS d").get().d);
    }
    if (cols.has('updated_at')) {
        fields.push('updated_at');
        values.push(db.prepare("SELECT datetime('now') AS d").get().d);
    }
    if (cols.has('auto_renew')) {
        fields.push('auto_renew');
        values.push(1);
    }
    const placeholders = fields.map(() => '?').join(', ');
    const info = db.prepare(
        `INSERT INTO subscriptions (${fields.join(', ')}) VALUES (${placeholders})`
    ).run(...values);
    createdSubs.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function seedAds(userId, count, { status = 'pending_review', archived = false } = {}) {
    const ids = [];
    for (let i = 0; i < count; i += 1) {
        const info = db.prepare(
            `INSERT INTO ads (advertiser_id, title, description, status, is_archived)
             VALUES (?, ?, ?, ?, ?)`
        ).run(userId, `P0Limit seed ${RUN_ID} ${i}`, 'seed', status, archived ? 1 : 0);
        ids.push(info.lastInsertRowid);
        createdAds.push(info.lastInsertRowid);
    }
    return ids;
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', adsRoutes);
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
                    const text = Buffer.concat(chunks).toString('utf8');
                    let json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
                    server.close(() => resolve({
                        status: res.statusCode,
                        body: text,
                        json
                    }));
                });
            });
            req.on('error', (err) => server.close(() => reject(err)));
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function withQueryStub(stub, fn) {
    const original = pool.query;
    pool.query = stub;
    try {
        return await fn();
    } finally {
        pool.query = original;
    }
}

async function run() {
    console.log('\nP0 advertisement limits\n');

    const planCols = columns('subscription_plans');
    assert.ok(planCols.has('max_ads'), 'subscription_plans.max_ads must exist');

    const helperSrc = fs.readFileSync(
        path.join(__dirname, '..', 'src', 'utils', 'subscription-helpers.js'),
        'utf8'
    );
    assert.ok(!helperSrc.includes('sp.max_images'), 'limit helper must not query max_images');
    assert.ok(helperSrc.includes('sp.max_ads'), 'limit helper must query max_ads');

    const app = buildApp();

    await test('Test 1 — valid subscription below limit → creation succeeds', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(5, 'below'));
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Below limit ${RUN_ID}`
        });
        assert.ok(res.status === 200 || res.status === 201, res.body);
        assert.ok(res.json && res.json.id, res.body);
        createdAds.push(res.json.id);
        const createdCount = db.prepare(
            'SELECT COUNT(*) AS n FROM ads WHERE advertiser_id = ?'
        ).get(userId).n;
        assert.strictEqual(Number(createdCount), 1, 'one create-ad request must insert one ad');
        const check = await checkAdLimit(userId);
        assert.strictEqual(check.can_create, true);
        assert.strictEqual(check.current_ads, 1);
        assert.strictEqual(check.max_ads, 5);
    });

    await test('Test 2 — limit reached → creation rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(1, 'cap1'));
        seedAds(userId, 1);
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Over cap ${RUN_ID}`
        });
        assert.strictEqual(res.status, 403, res.body);
        assert.ok(res.json && res.json.error);
        assert.strictEqual(res.json.current_ads, 1);
        assert.strictEqual(res.json.max_ads, 1);
        const count = db.prepare(
            'SELECT COUNT(*) AS n FROM ads WHERE advertiser_id = ?'
        ).get(userId).n;
        assert.strictEqual(Number(count), 1);
    });

    await test('Test 3 — no valid subscription follows Free-plan policy', async () => {
        const userId = nextUserId();
        createUser(userId);
        const check = await checkAdLimit(userId);
        assert.ok(check.httpStatus === 200 || check.httpStatus === 403 || check.httpStatus === 503);
        if (check.httpStatus === 503) {
            assert.strictEqual(check.can_create, false);
            return;
        }
        assert.strictEqual(check.plan_name, 'Free');
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `No sub ${RUN_ID}`
        });
        if (check.can_create) {
            assert.ok(res.status === 200 || res.status === 201, res.body);
            createdAds.push(res.json.id);
        } else {
            assert.strictEqual(res.status, 403, res.body);
        }
    });

    await test('Test 4 — subscription query failure → creation rejected (503)', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(50, 'fail'));
        const original = pool.query.bind(pool);
        await withQueryStub(async function stubbed(sql, params) {
            const text = String(sql);
            if (/FROM subscriptions/i.test(text) || /FROM subscription_plans/i.test(text)) {
                throw new Error('simulated subscription query failure');
            }
            return original(sql, params);
        }, async () => {
            const check = await checkAdLimit(userId);
            assert.strictEqual(check.can_create, false);
            assert.strictEqual(check.httpStatus, 503);
            assert.strictEqual(check.message, UNAVAILABLE_MESSAGE);

            const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
                title: `DB fail ${RUN_ID}`
            });
            assert.strictEqual(res.status, 503, res.body);
            assert.strictEqual(res.json.error, UNAVAILABLE_MESSAGE);
            assert.ok(!res.body.includes('simulated'));
            assert.ok(!res.body.toLowerCase().includes('sqlite'));
        });
        const count = db.prepare(
            'SELECT COUNT(*) AS n FROM ads WHERE advertiser_id = ?'
        ).get(userId).n;
        assert.strictEqual(Number(count), 0);
    });

    await test('Test 5 — POST /api/create-ad enforces the limit', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(1, 'create-ad'));
        const first = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Create-ad first ${RUN_ID}`
        });
        assert.ok(first.status === 200 || first.status === 201, first.body);
        createdAds.push(first.json.id);
        const second = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Create-ad second ${RUN_ID}`
        });
        assert.strictEqual(second.status, 403, second.body);
    });

    await test('Test 6 — POST /api/ads enforces the limit', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(1, 'ads'));
        const first = await requestApp(app, 'POST', '/api/ads', authHeader(userId), {
            title: `Ads first ${RUN_ID}`
        });
        assert.ok(first.status === 200 || first.status === 201, first.body);
        createdAds.push(first.json.id);
        const second = await requestApp(app, 'POST', '/api/ads', authHeader(userId), {
            title: `Ads second ${RUN_ID}`
        });
        assert.strictEqual(second.status, 403, second.body);
    });

    await test('Test 7 — client cannot manipulate advertiser/subscription identity', async () => {
        const ownerId = nextUserId();
        const otherId = nextUserId();
        createUser(ownerId);
        createUser(otherId);
        insertSubscription(ownerId, insertPlan(5, 'owner'));
        insertSubscription(otherId, insertPlan(0, 'other-zero'));
        const res = await requestApp(app, 'POST', '/api/ads', authHeader(ownerId), {
            title: `Identity ${RUN_ID}`,
            advertiser_id: otherId,
            user_id: otherId,
            subscription_id: 999999,
            plan_id: 999999,
            can_create: true
        });
        assert.ok(res.status === 200 || res.status === 201, res.body);
        createdAds.push(res.json.id);
        assert.strictEqual(Number(res.json.advertiser_id), ownerId);
        const row = db.prepare('SELECT advertiser_id FROM ads WHERE id = ?').get(res.json.id);
        assert.strictEqual(Number(row.advertiser_id), ownerId);
        const otherCount = db.prepare(
            'SELECT COUNT(*) AS n FROM ads WHERE advertiser_id = ?'
        ).get(otherId).n;
        assert.strictEqual(Number(otherCount), 0);
    });

    await test('Test 8 — client cannot bypass the limit using advertisement status', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(1, 'status'));
        seedAds(userId, 1, { status: 'draft' });
        const res = await requestApp(app, 'POST', '/api/ads', authHeader(userId), {
            title: `Status bypass ${RUN_ID}`,
            status: 'archived',
            is_archived: true,
            is_draft: true
        });
        assert.strictEqual(res.status, 403, res.body);
        const count = db.prepare(
            'SELECT COUNT(*) AS n FROM ads WHERE advertiser_id = ?'
        ).get(userId).n;
        assert.strictEqual(Number(count), 1);
    });

    await test('Test 9 — invalid subscription/plan is rejected safely', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(-7, 'invalid-max'));
        const check = await checkAdLimit(userId);
        assert.strictEqual(check.can_create, false);
        assert.strictEqual(check.httpStatus, 503);
        assert.strictEqual(check.message, UNAVAILABLE_MESSAGE);
        const res = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Invalid plan ${RUN_ID}`
        });
        assert.strictEqual(res.status, 503, res.body);
        assert.strictEqual(res.json.error, UNAVAILABLE_MESSAGE);
        assert.ok(!res.body.toLowerCase().includes('sqlite'));
        assert.ok(!res.body.includes('max_ads'));
    });

    await test('Test 10 — existing valid advertisement creation behavior remains intact', async () => {
        const userId = nextUserId();
        const otherId = nextUserId();
        createUser(userId);
        createUser(otherId);
        insertSubscription(userId, insertPlan(10, 'intact'));
        const missing = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            description: 'no title'
        });
        assert.strictEqual(missing.status, 400);
        const created = await requestApp(app, 'POST', '/api/create-ad', authHeader(userId), {
            title: `Intact ${RUN_ID}`,
            status: 'active',
            advertiser_id: otherId
        });
        assert.ok(created.status === 200 || created.status === 201, created.body);
        createdAds.push(created.json.id);
        assert.strictEqual(created.json.status, 'pending_review');
        assert.strictEqual(Number(created.json.advertiser_id), userId);
        const viaAds = await requestApp(app, 'POST', '/api/ads', authHeader(userId), {
            title: `Intact ads ${RUN_ID}`
        });
        assert.ok(viaAds.status === 200 || viaAds.status === 201, viaAds.body);
        createdAds.push(viaAds.json.id);
        assert.strictEqual(viaAds.json.status, 'pending_review');
    });

    await test('Helper never fail-opens when COUNT query throws', async () => {
        const userId = nextUserId();
        createUser(userId);
        insertSubscription(userId, insertPlan(10, 'count-fail'));
        const original = pool.query.bind(pool);
        await withQueryStub(async function stubbed(sql, params) {
            if (/COUNT\(\*\)/i.test(String(sql))) {
                throw new Error('simulated count failure');
            }
            return original(sql, params);
        }, async () => {
            const check = await checkAdLimit(userId);
            assert.strictEqual(check.can_create, false);
            assert.strictEqual(check.httpStatus, 503);
        });
    });

    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdSubs) {
        try { db.prepare('DELETE FROM subscriptions WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdPlans) {
        try { db.prepare('DELETE FROM subscription_plans WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }

    console.log(`\nP0 ad-limit results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
