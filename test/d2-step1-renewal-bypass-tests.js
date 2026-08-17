/**
 * D2 Step 1 — Legacy renewal bypass blocking tests
 *
 * Validates POST /api/billing/process-renewals cannot extend canonical subscriptions.
 *
 * Run: node test/d2-step1-renewal-bypass-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step1_test_secret';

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
    return 890000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `D2 ${RUN_ID}`, `d2_${RUN_ID}_${userId}@test.local`);
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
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

function createDueActiveSubscription(userId, planId) {
    const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
    const result = db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
         VALUES (?, ?, 'active', datetime('now', '-31 days'), ?, 1, datetime('now'), datetime('now'))`
    ).run(userId, planId, endDate);
    return result.lastInsertRowid;
}

function buildTestApp() {
    const app = express();
    app.use(express.json());
    const paymentFinancialPlatform = require('../payment-financial-platform');
    app.use('/api', paymentFinancialPlatform);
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

async function callLegacyRenewals(app, headers = {}, body = {}) {
    return requestApp(app, 'POST', '/api/billing/process-renewals', headers, body);
}

async function paidCheckout(userId, planId) {
    const { initiateCheckout } = require('../src/payments/subscription-checkout');
    return initiateCheckout({
        userId,
        planId,
        provider: 'stripe',
        billingCycle: 'monthly',
        paymentMethod: 'stripe',
        metadata: { d2Step1: RUN_ID }
    });
}

async function runSuite() {
    console.log('=== D2 Step 1 — Renewal Bypass Blocking Tests ===\n');

    const app = buildTestApp();
    const paidPlan = getPaidPlan();
    assert.ok(paidPlan, 'Paid plan must exist for tests');

    await test('TEST 1: Unauthenticated process-renewals cannot extend subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createDueActiveSubscription(userId, paidPlan.id);
            const before = loadSubscription(subId);
            const res = await callLegacyRenewals(app);
            assert.strictEqual(res.status, 410);
            assert.strictEqual(res.json.error, 'LEGACY_RENEWAL_DISABLED');
            const after = loadSubscription(subId);
            assert.strictEqual(after.end_date, before.end_date);
            assert.strictEqual(after.status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 2: Authenticated user cannot directly extend subscription via legacy route', async () => {
        const userId = nextUserId();
        createUser(userId);
        const token = generateJWT({ id: userId, email: `d2_${RUN_ID}_${userId}@test.local`, role: 'user' });
        try {
            const subId = createDueActiveSubscription(userId, paidPlan.id);
            const before = loadSubscription(subId);
            const res = await callLegacyRenewals(app, { Authorization: `Bearer ${token}` });
            assert.strictEqual(res.status, 410);
            assert.strictEqual(res.json.error, 'LEGACY_RENEWAL_DISABLED');
            const after = loadSubscription(subId);
            assert.strictEqual(after.end_date, before.end_date);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: Client-supplied subscription_id cannot bypass ownership', async () => {
        const ownerId = nextUserId();
        const attackerId = nextUserId();
        createUser(ownerId);
        createUser(attackerId);
        const token = generateJWT({ id: attackerId, email: `d2_${RUN_ID}_${attackerId}@test.local`, role: 'user' });
        try {
            const subId = createDueActiveSubscription(ownerId, paidPlan.id);
            const before = loadSubscription(subId);
            const res = await callLegacyRenewals(
                app,
                { Authorization: `Bearer ${token}` },
                { subscription_id: subId, user_id: attackerId }
            );
            assert.strictEqual(res.status, 410);
            const after = loadSubscription(subId);
            assert.strictEqual(after.end_date, before.end_date);
        } finally {
            cleanupUser(ownerId);
            cleanupUser(attackerId);
        }
    });

    await test('TEST 4: Client-supplied user_id cannot bypass ownership', async () => {
        const victimId = nextUserId();
        createUser(victimId);
        try {
            const subId = createDueActiveSubscription(victimId, paidPlan.id);
            const before = loadSubscription(subId);
            const res = await callLegacyRenewals(app, {}, { user_id: victimId, subscription_id: subId });
            assert.strictEqual(res.status, 410);
            const after = loadSubscription(subId);
            assert.strictEqual(after.end_date, before.end_date);
        } finally {
            cleanupUser(victimId);
        }
    });

    await test('TEST 5: Legacy route does not mark any payment completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            createDueActiveSubscription(userId, paidPlan.id);
            const checkout = await paidCheckout(userId, paidPlan.id);
            assert.strictEqual(loadPayment(checkout.payment.id).payment_status, 'pending');
            await callLegacyRenewals(app);
            assert.strictEqual(loadPayment(checkout.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Legacy route does not mark any invoice paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            createDueActiveSubscription(userId, paidPlan.id);
            const checkout = await paidCheckout(userId, paidPlan.id);
            assert.strictEqual(loadInvoiceForPayment(checkout.payment.id).status, 'pending');
            await callLegacyRenewals(app);
            assert.strictEqual(loadInvoiceForPayment(checkout.payment.id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Legacy route leaves subscription end_date unchanged (regression)', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createDueActiveSubscription(userId, paidPlan.id);
            const beforeEnd = loadSubscription(subId).end_date;
            await callLegacyRenewals(app, {}, { force: true, extend_days: 365 });
            const afterEnd = loadSubscription(subId).end_date;
            assert.strictEqual(afterEnd, beforeEnd);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Canonical initiateRenewal() remains functional', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            const subInsert = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const result = await initiateRenewal({ userId, subscriptionId: subInsert.lastInsertRowid });
            assert.ok(result.payment);
            assert.strictEqual(result.payment.payment_status, 'pending');
            assert.strictEqual(loadSubscription(result.subscription.id).status, 'active');
            assert.strictEqual(loadSubscription(result.subscription.id).end_date, endDate);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Provider-confirmed renewal extends end_date once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            const subInsert = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);
            const { initiateRenewal, confirmFromProvider } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subInsert.lastInsertRowid });
            const beforeEnd = loadSubscription(renewal.subscription.id).end_date;
            await confirmFromProvider({
                paymentId: renewal.payment.id,
                providerVerification: { status: 'succeeded', providerTransactionId: `d2_renew_${RUN_ID}` },
                userId
            });
            const after = loadSubscription(renewal.subscription.id);
            assert.strictEqual(after.status, 'active');
            assert.strictEqual(loadPayment(renewal.payment.id).payment_status, 'completed');
            assert.strictEqual(loadInvoiceForPayment(renewal.payment.id).status, 'paid');
            assert.notStrictEqual(after.end_date, beforeEnd);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Route remains registered but returns LEGACY_RENEWAL_DISABLED', async () => {
        const paymentFinancialPlatform = require('../payment-financial-platform');
        const routes = paymentFinancialPlatform.stack
            .map((l) => (l.route ? l.route.path : null))
            .filter(Boolean);
        assert.ok(routes.includes('/billing/process-renewals'));
        const res = await callLegacyRenewals(app);
        assert.strictEqual(res.status, 410);
        assert.match(res.json.message, /canonical D1/i);
    });

    console.log('\n=== D2 Step 1 Test Summary ===');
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
