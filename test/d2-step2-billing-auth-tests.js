/**
 * D2 Step 2 — Billing API authentication & authorization tests
 *
 * Run: node test/d2-step2-billing-auth-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step2_test_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;

function nextUserId() {
    userSeq += 1;
    return 891000000 + (process.pid % 1000) * 10000 + userSeq;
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
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `D2S2 ${RUN_ID}`, `d2s2_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s2_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM webhook_events WHERE payload LIKE ?').run(`%${RUN_ID}%`);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM checkout_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function getPaidPlan() {
    return db.prepare(
        `SELECT * FROM subscription_plans
         WHERE price > 0 AND (is_active = 1 OR is_active = true)
         ORDER BY price ASC LIMIT 1`
    ).get();
}

function loadSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function loadInvoiceForPayment(paymentId) {
    return db.prepare('SELECT * FROM invoices WHERE payment_id = ?').get(paymentId);
}

function buildBillingApp() {
    const app = express();
    app.use(express.json());
    app.use(require('../billing-api'));
    return app;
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

async function runSuite() {
    console.log('=== D2 Step 2 — Billing API Auth Tests ===\n');

    const app = buildBillingApp();
    const paidPlan = getPaidPlan();
    assert.ok(paidPlan, 'Paid plan required');

    await test('TEST 1: Unauthenticated billing request rejected', async () => {
        const res = await requestApp(app, 'GET', '/api/billing/subscription');
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 2: Valid JWT allows authorized billing route', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(app, 'GET', '/api/billing/subscription', {
                Authorization: `Bearer ${tokenFor(userId)}`
            });
            assert.strictEqual(res.status, 200);
            assert.ok('subscription' in res.json || res.json.isFree === true);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: User A cannot access User B subscription data', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userB, paidPlan.id, endDate);

            const res = await requestApp(app, 'GET', '/api/billing/subscription', {
                Authorization: `Bearer ${tokenFor(userA)}`
            });
            assert.strictEqual(res.status, 200);
            if (res.json.subscription) {
                assert.notStrictEqual(Number(res.json.subscription.user_id), userB);
            } else {
                assert.ok(res.json.isFree === true || res.json.subscription === null);
            }
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 4: User A billing history excludes User B payments', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const payB = db.prepare(
                `INSERT INTO payments (user_id, amount, currency, payment_method, payment_status, transaction_id, created_at, updated_at)
                 VALUES (?, 99.99, 'MAD', 'stripe', 'completed', ?, datetime('now'), datetime('now'))`
            ).run(userB, `txn_b_${RUN_ID}`);

            const res = await requestApp(app, 'GET', '/api/billing/history', {
                Authorization: `Bearer ${tokenFor(userA)}`
            });
            assert.strictEqual(res.status, 200);
            const ids = (res.json.payments || []).map((p) => p.id);
            assert.ok(!ids.includes(payB.lastInsertRowid));
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 5: User A invoices exclude User B invoices', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const invB = db.prepare(
                `INSERT INTO invoices (user_id, amount, status, invoice_number, created_at)
                 VALUES (?, 49.99, 'paid', ?, datetime('now'))`
            ).run(userB, `INV-B-${RUN_ID}`);

            const res = await requestApp(app, 'GET', '/api/billing/invoices', {
                Authorization: `Bearer ${tokenFor(userA)}`
            });
            assert.strictEqual(res.status, 200);
            const ids = (res.json.invoices || []).map((i) => i.id);
            assert.ok(!ids.includes(invB.lastInsertRowid));
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 6: Client user_id cannot override req.user.id on renew', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userB, paidPlan.id, endDate);
            db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userA, paidPlan.id, endDate);

            const beforeB = db.prepare('SELECT COUNT(*) AS c FROM payments WHERE user_id = ?').get(userB).c;
            const res = await requestApp(
                app,
                'POST',
                '/api/billing/renew',
                { Authorization: `Bearer ${tokenFor(userA)}` },
                { user_id: userB, payment_method: 'stripe' }
            );
            assert.strictEqual(res.status, 201);
            assert.strictEqual(Number(res.json.payment.user_id), userA);
            const afterB = db.prepare('SELECT COUNT(*) AS c FROM payments WHERE user_id = ?').get(userB).c;
            assert.strictEqual(afterB, beforeB);
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 7: Client userId cannot override req.user.id on checkout', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const res = await requestApp(
                app,
                'POST',
                '/api/subscriptions/create',
                { Authorization: `Bearer ${tokenFor(userA)}` },
                { plan_id: paidPlan.id, userId: userB, payment_method: 'stripe' }
            );
            assert.strictEqual(res.status, 201);
            assert.strictEqual(Number(res.json.payment.user_id), userA);
            assert.strictEqual(Number(res.json.subscription.user_id), userA);
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'incomplete');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 8: Admin stats without authentication rejected', async () => {
        const res = await requestApp(app, 'GET', '/api/billing/admin/stats');
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 9: Authenticated non-admin rejected from admin stats', async () => {
        const userId = nextUserId();
        createUser(userId, 'user');
        try {
            const res = await requestApp(app, 'GET', '/api/billing/admin/stats', {
                Authorization: `Bearer ${tokenFor(userId, 'user')}`
            });
            assert.strictEqual(res.status, 403);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Authorized admin can access admin stats', async () => {
        const adminId = nextUserId();
        createUser(adminId, 'admin');
        try {
            const res = await requestApp(app, 'GET', '/api/billing/admin/stats', {
                Authorization: `Bearer ${tokenFor(adminId, 'admin')}`
            });
            assert.strictEqual(res.status, 200);
            assert.ok(res.json.summary);
        } finally {
            cleanupUser(adminId);
        }
    });

    await test('TEST 11: Admin stats uses payment_status column correctly', async () => {
        const adminId = nextUserId();
        const payerId = nextUserId();
        createUser(adminId, 'admin');
        createUser(payerId);
        try {
            db.prepare(
                `INSERT INTO payments (user_id, amount, currency, payment_method, payment_status, transaction_id, created_at, updated_at)
                 VALUES (?, 25.50, 'MAD', 'stripe', 'completed', ?, datetime('now'), datetime('now'))`
            ).run(payerId, `admin_stat_${RUN_ID}`);

            const res = await requestApp(app, 'GET', '/api/billing/admin/stats', {
                Authorization: `Bearer ${tokenFor(adminId, 'admin')}`
            });
            assert.strictEqual(res.status, 200);
            assert.ok(Number(res.json.summary.revenueToday) >= 25.5);
        } finally {
            cleanupUser(adminId);
            cleanupUser(payerId);
        }
    });

    await test('TEST 12: Legacy billing webhook activation remains blocked', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await (async () => {
                const { initiateCheckout } = require('../src/payments/subscription-checkout');
                return initiateCheckout({
                    userId,
                    planId: paidPlan.id,
                    provider: 'stripe',
                    billingCycle: 'monthly',
                    paymentMethod: 'stripe'
                });
            })();

            const res = await requestApp(
                app,
                'POST',
                '/api/billing/webhook',
                { 'Content-Type': 'application/json' },
                {
                    provider: 'stripe',
                    event_type: 'payment.succeeded',
                    event_id: `d2s2_webhook_${RUN_ID}`,
                    data: { payment_id: checkout.payment.id }
                }
            );
            assert.strictEqual(res.status, 403);
            assert.strictEqual(res.json.error, 'WEBHOOK_VERIFICATION_REQUIRED');
            assert.strictEqual(loadPayment(checkout.payment.id).payment_status, 'pending');
            assert.notStrictEqual(loadSubscription(checkout.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Billing route cannot directly activate paid subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(
                app,
                'POST',
                '/api/subscriptions/create',
                { Authorization: `Bearer ${tokenFor(userId)}` },
                { plan_id: paidPlan.id, payment_method: 'stripe', subscription_status: 'active', payment_status: 'completed' }
            );
            assert.strictEqual(res.status, 201);
            const sub = loadSubscription(res.json.subscription.id);
            const pay = loadPayment(res.json.payment.id);
            assert.strictEqual(sub.status, 'incomplete');
            assert.strictEqual(pay.payment_status, 'pending');
            assert.notStrictEqual(loadInvoiceForPayment(pay.id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Billing renew does not extend end_date before confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);

            const res = await requestApp(
                app,
                'POST',
                '/api/billing/renew',
                { Authorization: `Bearer ${tokenFor(userId)}` },
                { payment_method: 'stripe' }
            );
            assert.strictEqual(res.status, 201);
            const sub = db.prepare(
                `SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 1`
            ).get(userId);
            assert.strictEqual(sub.end_date, endDate);
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Canonical D1 checkout via billing-api remains functional', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(
                app,
                'POST',
                '/api/subscriptions/create',
                { Authorization: `Bearer ${tokenFor(userId)}` },
                { plan_id: paidPlan.id, payment_method: 'stripe' }
            );
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Canonical D1 renewal via billing-api remains functional', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);

            const res = await requestApp(
                app,
                'POST',
                '/api/billing/renew',
                { Authorization: `Bearer ${tokenFor(userId)}` },
                { payment_method: 'stripe' }
            );
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.renewal, true);
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Canonical D1 verifyPayment remains functional after billing checkout', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(
                app,
                'POST',
                '/api/subscriptions/create',
                { Authorization: `Bearer ${tokenFor(userId)}` },
                { plan_id: paidPlan.id, payment_method: 'stripe' }
            );
            const paymentService = require('../payment-service');
            const verify = await paymentService.verifyPayment({
                paymentId: res.json.payment.id,
                userId
            });
            assert.strictEqual(verify.success, true);
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'completed');
            assert.strictEqual(loadSubscription(res.json.subscription.id).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Public payment-methods route remains accessible without JWT', async () => {
        const res = await requestApp(app, 'GET', '/api/billing/payment-methods');
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json.supported));
    });

    console.log('\n=== D2 Step 2 Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
    process.exit(failed === 0 ? 0 : 1);
}

runSuite().catch((err) => {
    console.error(err);
    process.exit(1);
});
