/**
 * D2 Step 7 — Subscription frontend migration tests
 *
 * Run: node test/d2-step7-subscription-frontend-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step7_test_secret';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');

reconcilePaymentSchema();

const SUBSCRIPTION_HTML = fs.readFileSync(
    path.join(__dirname, '../subscription.html'),
    'utf8'
);

function hasLegacySubscribeFetchCall(src) {
    return /fetch\([^)]*\/api\/subscribe/.test(src);
}

function countLegacySubscribeFetchCalls(src) {
    const matches = src.match(/fetch\([^)]*\/api\/subscribe/g);
    return matches ? matches.length : 0;
}

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerMock = null;

function nextUserId() {
    userSeq += 1;
    return 897000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId, emailSuffix = 'user') {
    db.prepare(
        `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `D2S7 ${RUN_ID}`, `d2s7_${RUN_ID}_${emailSuffix}@test.local`);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `d2s7_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function getPlanByName(name) {
    return db.prepare(
        `SELECT * FROM subscription_plans WHERE name = ? AND (is_active IS NULL OR is_active = 1) LIMIT 1`
    ).get(name);
}

function buildSubscriptionApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/subscription/subscription-routes'));
    app.use('/api', require('../src/modules/payment/payment-routes'));
    return app;
}

function requestApp(app, method, route, headers = {}, body = null) {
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
                path: route,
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
            req.on('error', (err) => { server.close(); reject(err); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function withProviderMock(mockResult, fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    providerMock = mockResult;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => mockResult
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerMock = null;
    });
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function loadSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

async function run() {
    console.log('=== D2 Step 7 — Subscription Frontend Tests ===\n');

    console.log('--- Section A — Static: Legacy endpoint removed ---');

    await test('TEST A: subscription.html does not call /api/subscribe', () => {
        assert.ok(!hasLegacySubscribeFetchCall(SUBSCRIPTION_HTML));
    });

    await test('TEST B: Paid checkout uses canonical POST /api/subscriptions/create', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('/api/subscriptions/create'));
        assert.ok(SUBSCRIPTION_HTML.includes("method: 'POST'") || SUBSCRIPTION_HTML.includes('method: "POST"'));
    });

    await test('TEST C: Frontend payload does not inject completion flags', () => {
        const createBlock = SUBSCRIPTION_HTML.slice(
            SUBSCRIPTION_HTML.indexOf('/api/subscriptions/create'),
            SUBSCRIPTION_HTML.indexOf('/api/subscriptions/create') + 800
        );
        assert.ok(!createBlock.includes('success: true'));
        assert.ok(!createBlock.includes("status: 'completed'"));
        assert.ok(!createBlock.includes("status: 'active'"));
        assert.ok(!createBlock.includes('payment_status'));
        assert.ok(!createBlock.includes('amount:'));
        assert.ok(!createBlock.includes('user_id'));
    });

    await test('TEST D: Frontend does not send client amount as authoritative price', () => {
        const bodySection = SUBSCRIPTION_HTML.match(/JSON\.stringify\(\{[\s\S]*?\}\)/g) || [];
        const checkoutBody = bodySection.find(b => b.includes('plan_id'));
        assert.ok(checkoutBody);
        assert.ok(!checkoutBody.includes('amount'));
        assert.ok(!checkoutBody.includes('price'));
        assert.ok(!checkoutBody.includes('total'));
    });

    await test('TEST E: JWT Authorization header is sent to protected endpoints', () => {
        assert.ok(SUBSCRIPTION_HTML.includes("'Authorization'") || SUBSCRIPTION_HTML.includes('"Authorization"'));
        assert.ok(SUBSCRIPTION_HTML.includes('Bearer'));
        assert.ok(SUBSCRIPTION_HTML.includes('authHeaders'));
    });

    await test('TEST F: Pending payment does not show immediate activation success', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('PENDING_PAYMENT'));
        assert.ok(SUBSCRIPTION_HTML.includes('requires_payment'));
        assert.ok(SUBSCRIPTION_HTML.includes('في انتظار تأكيد الدفع'));
        const oldSuccess = "showToast('تم الاشتراك في خطة ' + planName + ' بنجاح!')";
        assert.ok(!SUBSCRIPTION_HTML.includes(oldSuccess));
    });

    await test('TEST G: Failed provider status has dedicated UI state', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('PAYMENT_FAILED'));
        assert.ok(SUBSCRIPTION_HTML.includes("providerStatus === 'failed'"));
        assert.ok(SUBSCRIPTION_HTML.includes('فشل الدفع'));
    });

    await test('TEST H: Free plan path uses same canonical create endpoint (backend decides)', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('data.free === true'));
        assert.ok(SUBSCRIPTION_HTML.includes('requires_payment === false'));
        assert.ok(!hasLegacySubscribeFetchCall(SUBSCRIPTION_HTML));
    });

    await test('TEST I: Payment verification uses POST /api/payments/verify', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('/api/payments/verify'));
        assert.ok(SUBSCRIPTION_HTML.includes('verifySubscriptionPayment'));
    });

    await test('TEST J: Successful confirmation polls backend subscription status', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('pollSubscriptionActive'));
        assert.ok(SUBSCRIPTION_HTML.includes('/api/my-subscription'));
        assert.ok(SUBSCRIPTION_HTML.includes("subStatus === 'active'"));
    });

    await test('TEST K: Network/provider failure does not assume success', () => {
        assert.ok(SUBSCRIPTION_HTML.includes('PAYMENT_UNAVAILABLE'));
        assert.ok(SUBSCRIPTION_HTML.includes('catch (err)'));
        assert.ok(SUBSCRIPTION_HTML.includes('لم يتم تأكيد الدفع'));
    });

    await test('TEST L: No legacy /api/subscribe fallback path', () => {
        assert.strictEqual(countLegacySubscribeFetchCalls(SUBSCRIPTION_HTML), 0);
    });

    console.log('\n--- Section B — Backend integration (canonical contracts) ---');

    await test('TEST M: Canonical create returns pending for paid plan', async () => {
        const userId = nextUserId();
        createUser(userId);
        const paidPlan = getPlanByName('PRO') || getPlanByName('Pro') || db.prepare(
            `SELECT * FROM subscription_plans WHERE price > 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
        ).get();
        assert.ok(paidPlan, 'paid plan required');
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: paidPlan.id, billing_cycle: 'monthly' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(res.json.payment_status, 'pending');
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST N: Verify activates subscription after provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        const paidPlan = getPlanByName('PRO') || getPlanByName('Pro') || db.prepare(
            `SELECT * FROM subscription_plans WHERE price > 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
        ).get();
        try {
            const app = buildSubscriptionApp();
            const createRes = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: paidPlan.id });
            const paymentId = createRes.json.payment.id;
            await withProviderMock({ status: 'succeeded' }, async () => {
                const verifyRes = await requestApp(app, 'POST', '/api/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
                assert.ok(verifyRes.json.success === true || verifyRes.status === 200);
            });
            assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
            assert.strictEqual(loadSubscription(createRes.json.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST O: Pending verify does not activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        const paidPlan = db.prepare(
            `SELECT * FROM subscription_plans WHERE price > 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
        ).get();
        try {
            const app = buildSubscriptionApp();
            const createRes = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: paidPlan.id });
            const paymentId = createRes.json.payment.id;
            await withProviderMock({ status: 'pending' }, async () => {
                const verifyRes = await requestApp(app, 'POST', '/api/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
                assert.notStrictEqual(verifyRes.json.success, true);
            });
            assert.strictEqual(loadSubscription(createRes.json.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST P: Free plan uses activateFreePlan via canonical create', async () => {
        const userId = nextUserId();
        createUser(userId, 'free');
        const freePlan = getPlanByName('Free') || getPlanByName('FREE') || db.prepare(
            `SELECT * FROM subscription_plans WHERE price = 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
        ).get();
        assert.ok(freePlan, 'free plan required');
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: freePlan.id });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.free, true);
            assert.strictEqual(res.json.requires_payment, false);
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'active');
            assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM payments WHERE user_id = ?').get(userId).c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST Q: Client completion injection rejected on create', async () => {
        const userId = nextUserId();
        createUser(userId);
        const paidPlan = db.prepare(
            `SELECT * FROM subscription_plans WHERE price > 0 LIMIT 1`
        ).get();
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {
                plan_id: paidPlan.id,
                status: 'active',
                payment_status: 'completed',
                success: true,
                amount: 1
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.notStrictEqual(loadSubscription(res.json.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST R: Unauthenticated create returns 401', async () => {
        const paidPlan = db.prepare(`SELECT * FROM subscription_plans WHERE price > 0 LIMIT 1`).get();
        const app = buildSubscriptionApp();
        const res = await requestApp(app, 'POST', '/api/subscriptions/create', {}, { plan_id: paidPlan.id });
        assert.strictEqual(res.status, 401);
    });

    console.log('\n=== D2 Step 7 Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
    process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
