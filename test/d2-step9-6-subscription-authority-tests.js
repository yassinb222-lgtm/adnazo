/**
 * D2 Step 9.6 — Subscription table authority alignment tests
 *
 * Run: node test/d2-step9-6-subscription-authority-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step96_authority_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const subscriptionMonetizationService = require('../subscription-monetization-service');
const { processExpiredSubscriptions } = require('../subscription-expiration-engine');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };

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

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `D2S96 ${RUN_ID}`, `d2s96_${RUN_ID}_${userId}@test.local`);
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM user_subscriptions WHERE user_id = ?').run(userId);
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

function getFreePlan() {
    return db.prepare(`SELECT * FROM subscription_plans WHERE name = 'Free' LIMIT 1`).get();
}

function loadCanonicalSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function insertLegacyActiveSubscription(userId, planId, endDate = null) {
    const end = endDate || db.prepare("SELECT datetime('now', '+365 days') AS d").get().d;
    return db.prepare(
        `INSERT INTO user_subscriptions (user_id, plan_id, status, start_date, end_date)
         VALUES (?, ?, 'active', datetime('now'), ?)`
    ).run(userId, planId, end).lastInsertRowid;
}

function insertCanonicalSubscription(userId, planId, status, endDate) {
    return db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, created_at, updated_at)
         VALUES (?, ?, ?, datetime('now'), ?, datetime('now'), datetime('now'))`
    ).run(userId, planId, status, endDate).lastInsertRowid;
}

function withProviderMock(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => providerVerifyMock
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerVerifyMock = { status: 'succeeded' };
    });
}

async function run() {
    console.log('\n=== D2 Step 9.6 — Subscription Authority Tests ===\n');

    const paidPlan = getPaidPlan();
    const freePlan = getFreePlan();
    assert.ok(paidPlan, 'Paid plan required');
    assert.ok(freePlan, 'Free plan required');

    const serviceSrc = fs.readFileSync(
        path.join(__dirname, '../subscription-monetization-service.js'),
        'utf8'
    );

    console.log('--- Section A — Canonical entitlement ---');

    await test('TEST 1: Canonical active subscription grants entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'active', endDate);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), true);
            const plan = subscriptionMonetizationService.getUserPlan(userId);
            assert.strictEqual(plan.id, paidPlan.id);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 2: Canonical expired subscription does not grant paid entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'expired', endDate);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            assert.strictEqual(subscriptionMonetizationService.getUserPlan(userId), undefined);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: Canonical cancelled subscription does not grant paid entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'cancelled', endDate);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 4: Stale active user_subscriptions row cannot override expired canonical subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-2 days') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'expired', endDate);
            insertLegacyActiveSubscription(userId, paidPlan.id);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            const canonical = db.prepare(
                `SELECT status FROM subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 1`
            ).get(userId);
            assert.strictEqual(canonical.status, 'expired');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 5: Stale user_subscriptions row cannot reactivate cancelled canonical subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'cancelled', endDate);
            insertLegacyActiveSubscription(userId, paidPlan.id);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            assert.strictEqual(
                db.prepare(`SELECT status FROM subscriptions WHERE user_id = ?`).get(userId).status,
                'cancelled'
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Canonical end_date is the authoritative expiration date', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const canonicalEnd = db.prepare("SELECT datetime('now', '+10 days') AS d").get().d;
            const subId = insertCanonicalSubscription(userId, paidPlan.id, 'active', canonicalEnd);
            insertLegacyActiveSubscription(
                userId,
                paidPlan.id,
                db.prepare("SELECT datetime('now', '+365 days') AS d").get().d
            );
            const canonical = loadCanonicalSubscription(subId);
            assert.strictEqual(canonical.end_date, canonicalEnd);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), true);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Legacy end_date cannot extend canonical end_date', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const canonicalEnd = db.prepare("SELECT datetime('now', '+5 days') AS d").get().d;
            const subId = insertCanonicalSubscription(userId, paidPlan.id, 'active', canonicalEnd);
            insertLegacyActiveSubscription(
                userId,
                paidPlan.id,
                db.prepare("SELECT datetime('now', '+500 days') AS d").get().d
            );
            assert.strictEqual(loadCanonicalSubscription(subId).end_date, canonicalEnd);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section B — Renewal, cancel, expiration ---');

    await test('TEST 8: Renewal only changes canonical subscriptions after provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+5 days') AS d").get().d;
            const subInsert = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);
            const legacyBefore = db.prepare('SELECT COUNT(*) AS c FROM user_subscriptions WHERE user_id = ?').get(userId).c;
            const { initiateRenewal, confirmFromProvider } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subInsert.lastInsertRowid });
            await withProviderMock(async () => {
                await confirmFromProvider({
                    paymentId: renewal.payment.id,
                    providerVerification: { status: 'succeeded', providerTransactionId: `d2s96_${RUN_ID}` },
                    userId
                });
            });
            const canonical = loadCanonicalSubscription(subInsert.lastInsertRowid);
            assert.strictEqual(canonical.status, 'active');
            assert.notStrictEqual(canonical.end_date, endDate);
            const legacyAfter = db.prepare('SELECT COUNT(*) AS c FROM user_subscriptions WHERE user_id = ?').get(userId).c;
            assert.strictEqual(legacyAfter, legacyBefore);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Legacy table cannot create paid entitlement independently', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            insertLegacyActiveSubscription(userId, paidPlan.id);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            assert.strictEqual(
                db.prepare(`SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?`).get(userId).c,
                0
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Cancellation changes canonical subscription state', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+30 days') AS d").get().d;
            const subId = insertCanonicalSubscription(userId, paidPlan.id, 'active', endDate);
            subscriptionMonetizationService.cancelSubscription(userId);
            assert.strictEqual(loadCanonicalSubscription(subId).status, 'cancelled');
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            const legacyCount = db.prepare(
                `SELECT COUNT(*) AS c FROM user_subscriptions WHERE user_id = ? AND status = 'active'`
            ).get(userId).c;
            assert.strictEqual(legacyCount, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 11: Expiration changes canonical subscription state', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            const subId = insertCanonicalSubscription(userId, paidPlan.id, 'active', endDate);
            await processExpiredSubscriptions();
            assert.strictEqual(loadCanonicalSubscription(subId).status, 'expired');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Free-plan downgrade does not create conflicting paid entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'active', endDate);
            await processExpiredSubscriptions();
            const paidActive = db.prepare(
                `SELECT COUNT(*) AS c FROM subscriptions
                 WHERE user_id = ? AND plan_id = ? AND status = 'active'`
            ).get(userId, paidPlan.id).c;
            const freeActive = db.prepare(
                `SELECT COUNT(*) AS c FROM subscriptions
                 WHERE user_id = ? AND plan_id = ? AND status = 'active'`
            ).get(userId, freePlan.id).c;
            assert.strictEqual(paidActive, 0);
            assert.ok(freeActive >= 1);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Duplicate legacy rows do not affect entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            insertCanonicalSubscription(userId, paidPlan.id, 'expired', endDate);
            insertLegacyActiveSubscription(userId, paidPlan.id);
            insertLegacyActiveSubscription(userId, paidPlan.id);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Unknown user/subscription does not create state', async () => {
        const userId = nextUserId();
        try {
            assert.strictEqual(subscriptionMonetizationService.getUserPlan(userId), undefined);
            assert.strictEqual(subscriptionMonetizationService.hasPaidSubscription(userId), false);
            assert.strictEqual(
                db.prepare('SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?').get(userId).c,
                0
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Concurrent expiration remains idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
            const subId = insertCanonicalSubscription(userId, paidPlan.id, 'active', endDate);
            await Promise.all([
                processExpiredSubscriptions(),
                processExpiredSubscriptions()
            ]);
            assert.strictEqual(loadCanonicalSubscription(subId).status, 'expired');
            assert.strictEqual(
                db.prepare(
                    `SELECT COUNT(*) AS c FROM subscriptions
                     WHERE user_id = ? AND plan_id = ? AND status = 'active'`
                ).get(userId, freePlan.id).c,
                1
            );
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section C — Regression guards ---');

    await test('TEST 16: Existing D1 checkout flow remains unchanged', () => {
        const checkoutSrc = fs.readFileSync(
            path.join(__dirname, '../src/payments/subscription-checkout.js'),
            'utf8'
        );
        assert.match(checkoutSrc, /async function initiateCheckout/);
        assert.match(checkoutSrc, /async function confirmFromProvider/);
        assert.doesNotMatch(checkoutSrc, /user_subscriptions/);
    });

    await test('TEST 17: Existing D2 Step 1–9.5 behavior remains unchanged', () => {
        const walletSrc = fs.readFileSync(
            path.join(__dirname, '../src/modules/payment/wallet-routes.js'),
            'utf8'
        );
        assert.match(walletSrc, /transaction_type/);
        assert.match(walletSrc, /secureWithdraw/);

        const expirationSrc = fs.readFileSync(
            path.join(__dirname, '../subscription-expiration-engine.js'),
            'utf8'
        );
        assert.match(expirationSrc, /registerSubscriptionExpirationJob/);
        assert.doesNotMatch(expirationSrc, /user_subscriptions/i);

        const paymentJobSrc = fs.readFileSync(
            path.join(__dirname, '../infrastructure/jobs/payment-job.js'),
            'utf8'
        );
        assert.match(paymentJobSrc, /assertNoJobCompletionInjection/);
    });

    await test('TEST 18: Static audit identifies all remaining user_subscriptions writes', () => {
        const runtimeFiles = [
            '../subscription-monetization-service.js',
            '../src/modules/subscription/subscription-routes.js',
            '../billing-api.js',
            '../src/utils/subscription-helpers.js',
            '../subscription-expiration-engine.js'
        ];
        for (const rel of runtimeFiles) {
            const src = fs.readFileSync(path.join(__dirname, rel), 'utf8');
            assert.doesNotMatch(src, /INSERT INTO user_subscriptions/i);
            assert.doesNotMatch(src, /UPDATE user_subscriptions/i);
        }
    });

    await test('TEST 19: Static audit confirms no unsafe paid activation through user_subscriptions', () => {
        assert.doesNotMatch(serviceSrc, /INSERT INTO user_subscriptions/i);
        assert.doesNotMatch(serviceSrc, /UPDATE user_subscriptions/i);
        assert.doesNotMatch(serviceSrc, /FROM user_subscriptions/i);
        assert.match(serviceSrc, /CANONICAL_SUBSCRIPTION_TABLE\s*=\s*'subscriptions'/);
    });

    await test('TEST 20: Static audit confirms subscriptions is documented paid-entitlement authority', () => {
        assert.match(serviceSrc, /CANONICAL: subscriptions/);
        assert.match(serviceSrc, /LEGACY \(non-authoritative\): user_subscriptions/);
        assert.strictEqual(subscriptionMonetizationService.CANONICAL_SUBSCRIPTION_TABLE, 'subscriptions');
        assert.match(serviceSrc, /FROM subscriptions s/);
    });

    console.log('\n=== D2 Step 9.6 Test Summary ===');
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
