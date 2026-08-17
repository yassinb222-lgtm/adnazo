/**
 * D2 Step 8 — Route consolidation & legacy bypass closure tests
 *
 * Run: node test/d2-step8-route-consolidation-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step8_test_secret';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');

reconcilePaymentSchema();

const SERVER_SRC = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const SUB_BILLING_SRC = fs.readFileSync(path.join(__dirname, '../src/payments/subscription-billing.js'), 'utf8');
const SUB_HTML = fs.readFileSync(path.join(__dirname, '../subscription.html'), 'utf8');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;

function nextUserId() {
    userSeq += 1;
    return 898000000 + (process.pid % 1000) * 10000 + userSeq;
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
        `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `D2S8 ${RUN_ID}`, `d2s8_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s8_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM webhook_events WHERE event_id LIKE ?').run(`d2s8_${RUN_ID}%`);
    db.prepare('DELETE FROM billing_audit_logs WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function getPaidPlan() {
    return db.prepare(
        `SELECT * FROM subscription_plans WHERE price > 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
    ).get();
}

function getFreePlan() {
    return db.prepare(
        `SELECT * FROM subscription_plans WHERE price = 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
    ).get();
}

function loadSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function buildSubscriptionApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/subscription/subscription-routes'));
    app.use('/api', require('../src/modules/payment/payment-routes'));
    app.use('/api', require('../src/modules/payment/subscription-routes'));
    return app;
}

function buildBillingApiApp() {
    const app = express();
    app.use(express.json());
    app.use(require('../billing-api'));
    return app;
}

function buildFinancialPlatformApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../payment-financial-platform'));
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
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return { ...instance, verifyPayment: async () => mockResult };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
    });
}

async function paidCheckout(userId, planId) {
    const { initiateCheckout } = require('../src/payments/subscription-checkout');
    return initiateCheckout({ userId, planId, provider: 'stripe' });
}

async function confirmPayment(paymentId, userId) {
    const paymentService = require('../payment-service');
    return withProviderMock(
        { status: 'succeeded', providerTransactionId: `mock_${paymentId}` },
        () => paymentService.verifyPayment({ paymentId, userId })
    );
}

function signStripePayload(payload, secret, timestamp) {
    const signed = `${timestamp}.${payload}`;
    const v1 = crypto.createHmac('sha256', secret).update(signed, 'utf8').digest('hex');
    return `t=${timestamp},v1=${v1}`;
}

async function run() {
    console.log('=== D2 Step 8 — Route Consolidation Tests ===\n');

    console.log('--- Section A — Route Discovery ---');

    await test('TEST 1: Canonical checkout route exists in subscription-routes', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../src/modules/subscription/subscription-routes.js'),
            'utf8'
        );
        assert.ok(src.includes('router.post("/subscriptions/create"'));
        assert.ok(src.includes('initiateCheckout'));
    });

    await test('TEST 2: Canonical renewal route exists', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../src/modules/subscription/subscription-routes.js'),
            'utf8'
        );
        assert.ok(src.includes('router.post("/subscriptions/renew"'));
        assert.ok(src.includes('initiateRenewal'));
    });

    await test('TEST 3: subscription.html does not fetch /api/subscribe', () => {
        assert.ok(!/fetch\([^)]*\/api\/subscribe/.test(SUB_HTML));
    });

    await test('TEST 4: /api/billing/process-renewals remains 410', async () => {
        const app = buildFinancialPlatformApp();
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(app, 'POST', '/api/billing/process-renewals', {
                Authorization: `Bearer ${tokenFor(userId)}`
            });
            assert.strictEqual(res.status, 410);
            assert.ok(res.json.error.includes('LEGACY_RENEWAL_DISABLED'));
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 5: subscription-routes registered before billing-api in server.js', () => {
        const subIdx = SERVER_SRC.indexOf("app.use('/api', subscriptionRoutes)");
        const billingIdx = SERVER_SRC.indexOf('app.use(billingApi)');
        assert.ok(subIdx > 0 && billingIdx > 0);
        assert.ok(subIdx < billingIdx, 'subscriptionRoutes must register before billingApi for /api/subscriptions/create');
    });

    console.log('\n--- Section B — Authentication ---');

    await test('TEST 6: Unauthenticated checkout rejected', async () => {
        const plan = getPaidPlan();
        const app = buildSubscriptionApp();
        const res = await requestApp(app, 'POST', '/api/subscriptions/create', {}, { plan_id: plan.id });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 7: Unauthenticated renewal rejected', async () => {
        const app = buildSubscriptionApp();
        const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {}, {});
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 8: Cross-user payment verification rejected', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userA, plan.id);
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/payments/verify', {
                Authorization: `Bearer ${tokenFor(userB)}`
            }, { payment_id: checkout.payment.id });
            assert.strictEqual(res.status, 403);
            assert.notStrictEqual(loadSubscription(checkout.subscription.id).status, 'active');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 9: Cross-user subscription renew rejected (no active sub)', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        const plan = getPaidPlan();
        try {
            await paidCheckout(userA, plan.id);
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userB)}`
            });
            assert.strictEqual(res.status, 404);
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 10: Admin billing stats require admin role', async () => {
        const userId = nextUserId();
        createUser(userId, 'user');
        try {
            const app = buildBillingApiApp();
            const res = await requestApp(app, 'GET', '/api/billing/admin/stats', {
                Authorization: `Bearer ${tokenFor(userId, 'user')}`
            });
            assert.strictEqual(res.status, 403);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section C — Financial Invariants ---');

    await test('TEST 11: Paid checkout does not activate subscription immediately', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'incomplete');
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Renewal initiation does not extend end_date', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await confirmPayment(checkout.payment.id, userId);
            const subBefore = loadSubscription(checkout.subscription.id);
            const endBefore = subBefore.end_date;

            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userId)}`
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadSubscription(checkout.subscription.id).end_date, endBefore);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Failed provider does not activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await withProviderMock({ status: 'failed' }, async () => {
                const paymentService = require('../payment-service');
                await paymentService.verifyPayment({ paymentId: checkout.payment.id, userId });
            });
            assert.notStrictEqual(loadSubscription(checkout.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Pending provider does not activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await withProviderMock({ status: 'pending' }, async () => {
                const paymentService = require('../payment-service');
                const result = await paymentService.verifyPayment({ paymentId: checkout.payment.id, userId });
                assert.notStrictEqual(result.success, true);
            });
            assert.strictEqual(loadSubscription(checkout.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Refunded payment cannot re-activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await confirmPayment(checkout.payment.id, userId);
            const paymentService = require('../payment-service');
            await paymentService.refundPayment({ paymentId: checkout.payment.id });
            await assert.rejects(
                () => paymentService.verifyPayment({ paymentId: checkout.payment.id, userId }),
                /cannot be verified|refunded/
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Provider confirmation activates exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await confirmPayment(checkout.payment.id, userId);
            const sub = loadSubscription(checkout.subscription.id);
            assert.strictEqual(sub.status, 'active');
            assert.strictEqual(loadPayment(checkout.payment.id).payment_status, 'completed');
            const invoice = db.prepare('SELECT * FROM invoices WHERE payment_id = ?').get(checkout.payment.id);
            assert.strictEqual(invoice.status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Legacy Protection ---');

    await test('TEST 17: subscription-billing processRenewal is disabled', async () => {
        const billing = require('../src/payments/subscription-billing');
        await assert.rejects(
            () => billing.processRenewal({ subscriptionId: 1 }),
            /disabled \(D2 Step 8\)|initiateRenewal/
        );
    });

    await test('TEST 18: Legacy processRenewal does not mutate subscription end_date', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await confirmPayment(checkout.payment.id, userId);
            const endBefore = loadSubscription(checkout.subscription.id).end_date;
            const billing = require('../src/payments/subscription-billing');
            await assert.rejects(() => billing.processRenewal({ subscriptionId: checkout.subscription.id }));
            assert.strictEqual(loadSubscription(checkout.subscription.id).end_date, endBefore);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: subscription-billing createSubscription is disabled', async () => {
        const billing = require('../src/payments/subscription-billing');
        await assert.rejects(
            () => billing.createSubscription({ userId: 1, planId: 1 }),
            /disabled \(D2 Step 8\)|initiateCheckout/
        );
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM subscriptions WHERE user_id = ?').get(userId).c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: runRenewalJob cannot extend subscriptions', async () => {
        const billing = require('../src/payments/subscription-billing');
        await assert.rejects(
            () => billing.runRenewalJob(),
            /disabled \(D2 Step 8\)/
        );
    });

    console.log('\n--- Section E — Concurrency ---');

    await test('TEST 21: Duplicate verify → one completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                const paymentService = require('../payment-service');
                await paymentService.verifyPayment({ paymentId: checkout.payment.id, userId });
                await paymentService.verifyPayment({ paymentId: checkout.payment.id, userId });
            });
            const paidCount = db.prepare(
                `SELECT COUNT(*) c FROM payments WHERE id = ? AND payment_status = 'completed'`
            ).get(checkout.payment.id).c;
            assert.strictEqual(paidCount, 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Concurrent verify → one completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                const paymentService = require('../payment-service');
                await Promise.all([
                    paymentService.verifyPayment({ paymentId: checkout.payment.id, userId }),
                    paymentService.verifyPayment({ paymentId: checkout.payment.id, userId })
                ]);
            });
            assert.strictEqual(loadPayment(checkout.payment.id).payment_status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Duplicate billing webhook does not activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const eventId = `d2s8_${RUN_ID}_wh_dup`;
        try {
            const checkout = await paidCheckout(userId, plan.id);
            const app = buildBillingApiApp();
            const body = {
                provider: 'stripe',
                event_type: 'payment.succeeded',
                event_id: eventId,
                data: { payment_id: checkout.payment.id }
            };
            const res1 = await requestApp(app, 'POST', '/api/billing/webhook', {}, body);
            const res2 = await requestApp(app, 'POST', '/api/billing/webhook', {}, body);
            assert.strictEqual(res1.status, 403);
            assert.strictEqual(res2.status, 403);
            assert.notStrictEqual(loadSubscription(checkout.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section F — Static Audit ---');

    await test('TEST 24: subscription-billing has no active INSERT on createSubscription', () => {
        assert.ok(SUB_BILLING_SRC.includes('Direct createSubscription() is disabled (D2 Step 8)'));
        assert.ok(!SUB_BILLING_SRC.includes("SUBSCRIPTION_STATUS.ACTIVE,\n                startDate"));
    });

    await test('TEST 25: billing create-checkout delegates to initiateCheckout', () => {
        const src = fs.readFileSync(path.join(__dirname, '../billing-api.js'), 'utf8');
        assert.ok(src.includes('createSubscriptionCheckout'));
        assert.ok(src.includes('D2 Step 8: delegates to canonical D1 initiateCheckout()'));
        assert.ok(!src.includes("INSERT INTO checkout_sessions"));
    });

    await test('TEST 26: Canonical checkout routes reject client amount in body (server-side plan price)', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id, amount: 1, price: 1, total: 1 });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(Number(loadPayment(res.json.payment.id).amount), Number(plan.price));
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 27: Client completion flags on verify do not bypass provider', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const checkout = await paidCheckout(userId, plan.id);
            await withProviderMock({ status: 'pending' }, async () => {
                const app = buildSubscriptionApp();
                const res = await requestApp(app, 'POST', '/api/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, {
                    payment_id: checkout.payment.id,
                    user_id: nextUserId(),
                    success: true,
                    status: 'completed'
                });
                assert.ok(res.status === 200 || res.status === 202);
                assert.notStrictEqual(res.json.success, true);
            });
            assert.strictEqual(loadSubscription(checkout.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section G — Compatibility ---');

    await test('TEST 28: billing-api create-checkout uses canonical pending flow', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const app = buildBillingApiApp();
            const res = await requestApp(app, 'POST', '/api/billing/create-checkout', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id, billing_cycle: 'monthly', payment_method: 'stripe' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(res.json.payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 29: Alternate canonical alias /api/subscription/subscribe pending for paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscription/subscribe', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 30: Free plan activation via canonical route (no payment row)', async () => {
        const userId = nextUserId();
        createUser(userId);
        const freePlan = getFreePlan();
        assert.ok(freePlan);
        try {
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: freePlan.id });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.free, true);
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'active');
            assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM payments WHERE user_id = ?').get(userId).c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n=== D2 Step 8 Test Summary ===');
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
