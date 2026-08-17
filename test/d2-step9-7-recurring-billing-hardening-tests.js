/**
 * D2 Step 9.7 — Recurring billing & renewal scheduling hardening tests
 *
 * Run: node test/d2-step9-7-recurring-billing-hardening-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step97_recurring_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const scheduler = require('../src/payments/recurring-billing-scheduler');
const enterprisePaymentService = require('../enterprise-payment-service');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerVerifyError = null;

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
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `D2S97 ${RUN_ID}`, `d2s97_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s97_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM recurring_billing WHERE user_id = ?').run(userId);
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

function loadRecurringBilling(id) {
    return db.prepare('SELECT * FROM recurring_billing WHERE id = ?').get(id);
}

function insertActiveSubscription(userId, planId, endDate, autoRenew = 1) {
    return db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
         VALUES (?, ?, 'active', datetime('now'), ?, ?, datetime('now'), datetime('now'))`
    ).run(userId, planId, endDate, autoRenew).lastInsertRowid;
}

function insertDueRecurringBilling(userId, planId, amount = 19.99) {
    const dueDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
    return db.prepare(
        `INSERT INTO recurring_billing (user_id, plan_id, amount, currency, billing_cycle, next_billing_date, status)
         VALUES (?, ?, ?, 'MAD', 'monthly', ?, 'active')`
    ).run(userId, planId, amount, dueDate).lastInsertRowid;
}

function subscriptionFinancialSnapshot(subscriptionId) {
    const sub = loadSubscription(subscriptionId);
    return {
        end_date: sub.end_date,
        status: sub.status
    };
}

function withProviderMock(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => {
                if (providerVerifyError) throw providerVerifyError;
                return providerVerifyMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerVerifyMock = { status: 'succeeded' };
        providerVerifyError = null;
    });
}

async function confirmWithMock(paymentId, verification, userId) {
    const { confirmFromProvider } = require('../src/payments/subscription-checkout');
    return confirmFromProvider({ paymentId, providerVerification: verification, userId });
}

function buildBillingApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../billing-api'));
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
            req.on('error', (err) => { server.close(); reject(err); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function run() {
    console.log('\n=== D2 Step 9.7 — Recurring Billing Hardening Tests ===\n');

    const paidPlan = getPaidPlan();
    assert.ok(paidPlan, 'Paid plan required');

    const schedulerSrc = fs.readFileSync(
        path.join(__dirname, '../src/payments/recurring-billing-scheduler.js'),
        'utf8'
    );
    const enterpriseSrc = fs.readFileSync(
        path.join(__dirname, '../enterprise-payment-service.js'),
        'utf8'
    );

    console.log('--- Section A — Discovery/static safety ---');

    await test('TEST 1: No direct end_date extension in recurring scheduler', () => {
        assert.doesNotMatch(schedulerSrc, /UPDATE subscriptions[\s\S]*?end_date\s*=/i);
        assert.doesNotMatch(schedulerSrc, /datetime\s*\(\s*'now',\s*'\+/i);
    });

    await test('TEST 2: No direct payment_status completion in recurring scheduler', () => {
        assert.doesNotMatch(schedulerSrc, /UPDATE payments[\s\S]*payment_status\s*=\s*'completed'/i);
        assert.doesNotMatch(schedulerSrc, /INSERT INTO payments[\s\S]*'completed'/i);
    });

    await test('TEST 3: No direct invoice paid mutation in recurring scheduler', () => {
        assert.doesNotMatch(schedulerSrc, /UPDATE invoices/i);
        assert.doesNotMatch(schedulerSrc, /status\s*=\s*'paid'/i);
    });

    await test('TEST 4: No client completion injection in scheduler', () => {
        assert.throws(
            () => scheduler.assertNoClientCompletionInjection({ payment_status: 'completed' }),
            /Client cannot inject/
        );
        assert.throws(
            () => scheduler.assertNoClientCompletionInjection({ success: true }),
            /Client cannot/
        );
    });

    console.log('--- Section B — Authentication/ownership ---');

    await test('TEST 5: Client user_id cannot control renewal identity', async () => {
        const ownerId = nextUserId();
        const attackerId = nextUserId();
        createUser(ownerId);
        createUser(attackerId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(ownerId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            await assert.rejects(
                () => initiateRenewal({
                    userId: attackerId,
                    subscriptionId: subId,
                    provider: 'stripe',
                    billingCycle: 'monthly'
                }),
                /ownership mismatch/i
            );
            assert.deepStrictEqual(subscriptionFinancialSnapshot(subId), {
                end_date: endDate,
                status: 'active'
            });
        } finally {
            cleanupUser(ownerId);
            cleanupUser(attackerId);
        }
    });

    await test('TEST 6: Unknown subscription cannot be renewed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            await assert.rejects(
                () => initiateRenewal({
                    userId,
                    subscriptionId: 999999999,
                    provider: 'stripe'
                }),
                /not found/i
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: User cannot renew another user\'s subscription', async () => {
        const ownerId = nextUserId();
        const otherId = nextUserId();
        createUser(ownerId);
        createUser(otherId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(ownerId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            await assert.rejects(
                () => initiateRenewal({
                    userId: otherId,
                    subscriptionId: subId,
                    provider: 'stripe'
                }),
                /ownership mismatch/i
            );
        } finally {
            cleanupUser(ownerId);
            cleanupUser(otherId);
        }
    });

    console.log('--- Section C — Payment lifecycle ---');

    await test('TEST 8: Renewal initiation creates pending payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            assert.strictEqual(renewal.payment.payment_status, 'pending');
            assert.strictEqual(loadInvoiceForPayment(renewal.payment.id).status, 'pending');
            assert.strictEqual(loadSubscription(subId).end_date, endDate);
        } finally {
            cleanupUser(userId);
        }
    });

    async function assertProviderLeavesSubscriptionUnchanged(status, setupFn) {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            const before = subscriptionFinancialSnapshot(subId);
            const paymentBefore = loadPayment(renewal.payment.id);
            const invoiceBefore = loadInvoiceForPayment(renewal.payment.id);

            if (setupFn) setupFn();

            const result = await confirmWithMock(
                renewal.payment.id,
                typeof status === 'object' ? status : { status },
                userId
            );

            const after = subscriptionFinancialSnapshot(subId);
            assert.deepStrictEqual(after, before);
            assert.notStrictEqual(loadPayment(renewal.payment.id).payment_status, 'completed');
            assert.strictEqual(loadInvoiceForPayment(renewal.payment.id).status, invoiceBefore.status);
            assert.ok(result.success === false || result.reason);
        } finally {
            cleanupUser(userId);
        }
    }

    await test('TEST 9: Pending provider response leaves subscription unchanged', async () => {
        await assertProviderLeavesSubscriptionUnchanged('pending');
    });

    await test('TEST 10: Processing provider response leaves subscription unchanged', async () => {
        await assertProviderLeavesSubscriptionUnchanged('processing');
    });

    await test('TEST 11: requires_action leaves subscription unchanged', async () => {
        await assertProviderLeavesSubscriptionUnchanged('requires_action');
    });

    await test('TEST 12: Provider unavailable leaves subscription unchanged', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            const before = subscriptionFinancialSnapshot(subId);
            providerVerifyError = new Error('provider unavailable');
            await withProviderMock(async () => {
                const paymentService = require('../payment-service');
                const verify = await paymentService.verifyPayment({ paymentId: renewal.payment.id, userId });
                assert.strictEqual(verify.success, false);
                assert.strictEqual(verify.reason, 'provider_unavailable');
            });
            assert.deepStrictEqual(subscriptionFinancialSnapshot(subId), before);
            assert.strictEqual(loadPayment(renewal.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Failed provider response does not extend subscription', async () => {
        await assertProviderLeavesSubscriptionUnchanged('failed');
    });

    await test('TEST 14: Successful provider confirmation extends subscription exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            await withProviderMock(async () => {
                await confirmWithMock(
                    renewal.payment.id,
                    { status: 'succeeded', providerTransactionId: `d2s97_${RUN_ID}` },
                    userId
                );
            });
            const sub = loadSubscription(subId);
            assert.strictEqual(loadPayment(renewal.payment.id).payment_status, 'completed');
            assert.strictEqual(loadInvoiceForPayment(renewal.payment.id).status, 'paid');
            assert.notStrictEqual(sub.end_date, endDate);
            assert.strictEqual(
                db.prepare(`SELECT COUNT(*) AS c FROM payments WHERE subscription_id = ? AND payment_status = 'completed'`).get(subId).c,
                1
            );
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section D — Scheduling ---');

    await test('TEST 15: next_billing_date does not advance before confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            insertActiveSubscription(userId, paidPlan.id, endDate);
            const billingId = insertDueRecurringBilling(userId, paidPlan.id);
            const before = loadRecurringBilling(billingId).next_billing_date;
            const results = await scheduler.processDueRecurringBillings();
            const initiated = results.find((r) => r.billing_id === billingId);
            assert.ok(initiated);
            assert.strictEqual(initiated.status, 'renewal_initiated');
            assert.strictEqual(loadRecurringBilling(billingId).next_billing_date, before);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: next_billing_date advances only after successful settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const billingId = insertDueRecurringBilling(userId, paidPlan.id);
            const beforeBillingDate = loadRecurringBilling(billingId).next_billing_date;

            const job1 = await scheduler.processDueRecurringBillings();
            const initiated = job1.find((r) => r.billing_id === billingId);
            assert.strictEqual(initiated.status, 'renewal_initiated');
            assert.strictEqual(loadRecurringBilling(billingId).next_billing_date, beforeBillingDate);

            await withProviderMock(async () => {
                await confirmWithMock(
                    initiated.payment_id,
                    { status: 'succeeded', providerTransactionId: `d2s97_settle_${RUN_ID}` },
                    userId
                );
            });

            const settled = scheduler.settleRecurringBillingIfPaymentConfirmed(loadRecurringBilling(billingId));
            assert.ok(settled && settled.settled);
            assert.notStrictEqual(loadRecurringBilling(billingId).next_billing_date, beforeBillingDate);
            assert.notStrictEqual(loadSubscription(subId).end_date, endDate);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Repeated job execution is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            insertActiveSubscription(userId, paidPlan.id, endDate);
            const billingId = insertDueRecurringBilling(userId, paidPlan.id);
            const first = await scheduler.processDueRecurringBillings();
            const second = await scheduler.processDueRecurringBillings();
            const firstInit = first.find((r) => r.billing_id === billingId);
            const secondInit = second.find((r) => r.billing_id === billingId);
            assert.strictEqual(firstInit.status, 'renewal_initiated');
            assert.strictEqual(secondInit.status, 'pending_renewal_exists');
            assert.strictEqual(
                db.prepare(`SELECT COUNT(*) AS c FROM payments WHERE user_id = ? AND payment_status = 'pending'`).get(userId).c,
                1
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Concurrent renewal confirmations produce one successful settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            const verification = { status: 'succeeded', providerTransactionId: `d2s97_conc_${RUN_ID}` };

            await withProviderMock(async () => {
                const [r1, r2] = await Promise.all([
                    confirmWithMock(renewal.payment.id, verification, userId),
                    confirmWithMock(renewal.payment.id, verification, userId)
                ]);
                assert.ok(r1.success || r2.success);
                assert.ok(r1.already_confirmed || r2.already_confirmed || (r1.success && r2.success));
            });

            assert.strictEqual(
                db.prepare(`SELECT COUNT(*) AS c FROM payments WHERE id = ? AND payment_status = 'completed'`).get(renewal.payment.id).c,
                1
            );
            assert.strictEqual(
                db.prepare(`SELECT COUNT(*) AS c FROM payments WHERE subscription_id = ? AND payment_status = 'completed'`).get(subId).c,
                1
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Already-confirmed renewal does not extend twice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertActiveSubscription(userId, paidPlan.id, endDate);
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' });
            await withProviderMock(async () => {
                await confirmWithMock(
                    renewal.payment.id,
                    { status: 'succeeded', providerTransactionId: `d2s97_idem_${RUN_ID}` },
                    userId
                );
            });
            const afterFirst = loadSubscription(subId).end_date;
            await withProviderMock(async () => {
                const again = await confirmWithMock(
                    renewal.payment.id,
                    { status: 'succeeded', providerTransactionId: `d2s97_idem_${RUN_ID}` },
                    userId
                );
                assert.strictEqual(again.already_confirmed, true);
            });
            assert.strictEqual(loadSubscription(subId).end_date, afterFirst);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Expired/terminal subscription is not incorrectly renewed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-5 days') AS d").get().d;
            const subId = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'expired', datetime('now', '-35 days'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate).lastInsertRowid;
            const { initiateRenewal } = require('../src/payments/subscription-checkout');
            await assert.rejects(
                () => initiateRenewal({ userId, subscriptionId: subId, provider: 'stripe' }),
                /active subscriptions/i
            );
            const autoRenewResults = await scheduler.processDueSubscriptionRenewals();
            assert.strictEqual(autoRenewResults.length, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section E — Regression ---');

    await test('TEST 21: D1 subscription payment flow remains intact', () => {
        const checkoutSrc = fs.readFileSync(path.join(__dirname, '../src/payments/subscription-checkout.js'), 'utf8');
        assert.match(checkoutSrc, /async function initiateCheckout/);
        assert.match(checkoutSrc, /async function confirmFromProvider/);
    });

    await test('TEST 22: D2 Steps 1–6 remain intact', () => {
        const pfSrc = fs.readFileSync(path.join(__dirname, '../payment-financial-platform.js'), 'utf8');
        assert.match(pfSrc, /LEGACY_RENEWAL_DISABLED/);
        const guardSrc = fs.readFileSync(path.join(__dirname, '../src/payments/provider-production-guard.js'), 'utf8');
        assert.match(guardSrc, /assertProductionProviderReady/);
    });

    await test('TEST 23: D2 Step 7 frontend flow remains intact', () => {
        const billingSrc = fs.readFileSync(path.join(__dirname, '../billing-api.js'), 'utf8');
        assert.match(billingSrc, /initiateRenewal/);
    });

    await test('TEST 24: D2 Step 8 disabled legacy renewal remains 410', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api', require('../payment-financial-platform'));
        const res = await requestApp(app, 'POST', '/api/billing/process-renewals', {}, {});
        assert.strictEqual(res.status, 410);
    });

    await test('TEST 25: D2 Step 9.1 refund flow remains intact', () => {
        const enterpriseRefundSrc = fs.readFileSync(path.join(__dirname, '../enterprise-payment-service.js'), 'utf8');
        assert.match(enterpriseRefundSrc, /isProviderRefundConfirmed/);
        assert.match(enterpriseRefundSrc, /settleEnterpriseRefund/);
    });

    await test('TEST 26: D2 Step 9.2 webhook security remains intact', () => {
        const pfSrc = fs.readFileSync(path.join(__dirname, '../payment-financial-platform.js'), 'utf8');
        assert.match(pfSrc, /verifyPfWebhookPayload/);
        assert.match(pfSrc, /pfWebhookRouter/);
    });

    await test('TEST 27: D2 Step 9.3 payment-job hardening remains intact', () => {
        const jobSrc = fs.readFileSync(path.join(__dirname, '../infrastructure/jobs/payment-job.js'), 'utf8');
        assert.match(jobSrc, /assertNoJobCompletionInjection/);
    });

    await test('TEST 28: D2 Step 9.4 expiration job remains intact', () => {
        const engineSrc = fs.readFileSync(path.join(__dirname, '../subscription-expiration-engine.js'), 'utf8');
        assert.match(engineSrc, /registerSubscriptionExpirationJob/);
    });

    await test('TEST 29: D2 Step 9.5 wallet withdrawal remains intact', () => {
        const walletSrc = fs.readFileSync(path.join(__dirname, '../src/modules/payment/wallet-routes.js'), 'utf8');
        assert.match(walletSrc, /transaction_type/);
        assert.match(walletSrc, /secureWithdraw/);
    });

    await test('TEST 30: D2 Step 9.6 subscription-table alignment remains intact', () => {
        const svcSrc = fs.readFileSync(path.join(__dirname, '../subscription-monetization-service.js'), 'utf8');
        assert.match(svcSrc, /CANONICAL_SUBSCRIPTION_TABLE/);
        assert.doesNotMatch(svcSrc, /INSERT INTO user_subscriptions/i);
        assert.doesNotMatch(enterpriseSrc, /UPDATE recurring_billing SET next_billing_date[\s\S]*createPayment/);
    });

    console.log('\n=== D2 Step 9.7 Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
        process.exit(1);
    }
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
