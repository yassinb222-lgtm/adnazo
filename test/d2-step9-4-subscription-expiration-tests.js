/**
 * D2 Step 9.4 — Subscription expiration job wiring tests
 *
 * Run: node test/d2-step9-4-subscription-expiration-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step94_expiration_secret';

const { db } = require('../db');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;

function nextUserId() {
    userSeq += 1;
    return 895000000 + (process.pid % 1000) * 10000 + userSeq;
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

function freshExpirationEngine() {
    const modulePath = require.resolve('../subscription-expiration-engine');
    delete require.cache[modulePath];
    return require('../subscription-expiration-engine');
}

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `D2S94 ${RUN_ID}`, `d2s94_${RUN_ID}_${userId}@test.local`);
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId);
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

function getFreePlan() {
    return db.prepare(
        `SELECT * FROM subscription_plans WHERE name = 'Free' LIMIT 1`
    ).get();
}

function loadSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function countActiveFreeSubscriptions(userId, freePlanId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM subscriptions
         WHERE user_id = ? AND plan_id = ? AND status = 'active'`
    ).get(userId, freePlanId).c;
}

function countCompletedPayments(userId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM payments
         WHERE user_id = ? AND payment_status = 'completed'`
    ).get(userId).c;
}

function createExpiredActiveSubscription(userId, planId) {
    const endDate = db.prepare("SELECT datetime('now', '-1 day') AS d").get().d;
    const insert = db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
         VALUES (?, ?, 'active', datetime('now', '-31 days'), ?, 0, datetime('now'), datetime('now'))`
    ).run(userId, planId, endDate);
    return insert.lastInsertRowid;
}

function createFutureActiveSubscription(userId, planId, daysAhead = 30) {
    const endDate = db.prepare(`SELECT datetime('now', '+${daysAhead} days') AS d`).get().d;
    const insert = db.prepare(
        `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
         VALUES (?, ?, 'active', datetime('now'), ?, 0, datetime('now'), datetime('now'))`
    ).run(userId, planId, endDate);
    return insert.lastInsertRowid;
}

async function run() {
    console.log('\n=== D2 Step 9.4 — Subscription Expiration Wiring Tests ===\n');

    const paidPlan = getPaidPlan();
    assert.ok(paidPlan, 'Paid plan required for tests');
    const freePlan = getFreePlan();
    assert.ok(freePlan, 'Free plan required for tests');

    const { processExpiredSubscriptions } = require('../subscription-expiration-engine');

    console.log('--- Section A — Expiration lifecycle ---');

    await test('TEST 1: Expired active paid subscription becomes expired', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            const result = await processExpiredSubscriptions();
            assert.ok(result.expired >= 1);
            const sub = loadSubscription(subId);
            assert.strictEqual(sub.status, 'expired');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 2: Non-expired active subscription remains active', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createFutureActiveSubscription(userId, paidPlan.id);
            await processExpiredSubscriptions();
            const sub = loadSubscription(subId);
            assert.strictEqual(sub.status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: Already-expired subscription is unchanged', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '-5 days') AS d").get().d;
            const insert = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, created_at, updated_at)
                 VALUES (?, ?, 'expired', datetime('now', '-35 days'), ?, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);
            const before = loadSubscription(insert.lastInsertRowid);
            await processExpiredSubscriptions();
            const after = loadSubscription(insert.lastInsertRowid);
            assert.strictEqual(after.status, 'expired');
            assert.strictEqual(after.end_date, before.end_date);
            assert.strictEqual(after.updated_at, before.updated_at);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 4: Expiration does not extend end_date', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            const beforeEnd = loadSubscription(subId).end_date;
            await processExpiredSubscriptions();
            const afterEnd = loadSubscription(subId).end_date;
            assert.strictEqual(afterEnd, beforeEnd);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 5: Expiration cannot mark an expired subscription active', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            await processExpiredSubscriptions();
            assert.strictEqual(loadSubscription(subId).status, 'expired');
            await processExpiredSubscriptions();
            assert.strictEqual(loadSubscription(subId).status, 'expired');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: A renewed subscription is not downgraded after renewal', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const endDate = db.prepare("SELECT datetime('now', '+5 days') AS d").get().d;
            const subInsert = db.prepare(
                `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
                 VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))`
            ).run(userId, paidPlan.id, endDate);
            const { initiateRenewal, confirmFromProvider } = require('../src/payments/subscription-checkout');
            const renewal = await initiateRenewal({ userId, subscriptionId: subInsert.lastInsertRowid });
            await confirmFromProvider({
                paymentId: renewal.payment.id,
                providerVerification: { status: 'succeeded', providerTransactionId: `d2s94_renew_${RUN_ID}` },
                userId
            });
            const renewed = loadSubscription(subInsert.lastInsertRowid);
            assert.strictEqual(renewed.status, 'active');
            const renewedEnd = renewed.end_date;
            assert.ok(new Date(renewedEnd) > new Date());

            await processExpiredSubscriptions();

            const after = loadSubscription(subInsert.lastInsertRowid);
            assert.strictEqual(after.status, 'active');
            assert.strictEqual(after.end_date, renewedEnd);
            assert.strictEqual(after.plan_id, paidPlan.id);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Expired subscription downgrades to free plan where logic permits', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            await processExpiredSubscriptions();
            assert.strictEqual(loadSubscription(subId).status, 'expired');
            assert.ok(countActiveFreeSubscriptions(userId, freePlan.id) >= 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: No fake payment completion occurs', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            createExpiredActiveSubscription(userId, paidPlan.id);
            const before = countCompletedPayments(userId);
            await processExpiredSubscriptions();
            const after = countCompletedPayments(userId);
            assert.strictEqual(after, before);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section B — Idempotency & concurrency ---');

    await test('TEST 9: No duplicate free subscription is created', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            createExpiredActiveSubscription(userId, paidPlan.id);
            await processExpiredSubscriptions();
            await processExpiredSubscriptions();
            assert.strictEqual(countActiveFreeSubscriptions(userId, freePlan.id), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Running expiration twice is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            const first = await processExpiredSubscriptions();
            const stateAfterFirst = loadSubscription(subId);
            const second = await processExpiredSubscriptions();
            const stateAfterSecond = loadSubscription(subId);
            assert.strictEqual(stateAfterFirst.status, 'expired');
            assert.strictEqual(stateAfterSecond.status, 'expired');
            assert.strictEqual(stateAfterSecond.end_date, stateAfterFirst.end_date);
            assert.strictEqual(second.expired, 0);
            assert.ok(first.expired >= 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 11: Concurrent expiration attempts produce one effective transition', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subId = createExpiredActiveSubscription(userId, paidPlan.id);
            const [r1, r2] = await Promise.all([
                processExpiredSubscriptions(),
                processExpiredSubscriptions()
            ]);
            const sub = loadSubscription(subId);
            assert.strictEqual(sub.status, 'expired');
            assert.strictEqual(countActiveFreeSubscriptions(userId, freePlan.id), 1);
            assert.ok(r1.expired + r2.expired >= 1);
            assert.ok(r1.expired + r2.expired <= 2);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Unknown/missing subscription does not create state', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const subCountBefore = db.prepare(
                'SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?'
            ).get(userId).c;
            await processExpiredSubscriptions();
            const subCountAfter = db.prepare(
                'SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?'
            ).get(userId).c;
            assert.strictEqual(subCountAfter, subCountBefore);
            assert.strictEqual(loadSubscription(999999999), undefined);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section C — Scheduler wiring ---');

    await test('TEST 13: Job failure is caught/logged and does not crash scheduler', async () => {
        const engine = freshExpirationEngine();
        let scheduledCallback;
        const mockCron = {
            scheduleCalls: 0,
            schedule(_expr, fn) {
                this.scheduleCalls += 1;
                scheduledCallback = fn;
                return {};
            }
        };
        engine.registerSubscriptionExpirationJob(mockCron);
        const originalPrepare = db.prepare;
        db.prepare = () => {
            throw new Error('simulated expiration failure');
        };
        const errors = [];
        const originalError = console.error;
        console.error = (...args) => errors.push(args.join(' '));
        try {
            scheduledCallback();
            await new Promise((resolve) => setTimeout(resolve, 100));
            assert.ok(errors.some((line) => line.includes('Job failed')));
            assert.ok(errors.some((line) => line.includes('simulated expiration failure')));
        } finally {
            console.error = originalError;
            db.prepare = originalPrepare;
        }
    });

    await test('TEST 14: Scheduler is actually registered in server.js', () => {
        const serverSrc = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
        assert.match(serverSrc, /subscription-expiration-engine/);
        assert.match(serverSrc, /registerSubscriptionExpirationJob\s*\(\s*cron\s*\)/);
    });

    await test('TEST 15: Scheduler does not register duplicate copies', () => {
        const engine = freshExpirationEngine();
        const mockCron = {
            scheduleCalls: 0,
            schedule() {
                this.scheduleCalls += 1;
                return {};
            }
        };
        const first = engine.registerSubscriptionExpirationJob(mockCron);
        const second = engine.registerSubscriptionExpirationJob(mockCron);
        assert.strictEqual(mockCron.scheduleCalls, 1);
        assert.strictEqual(first.registered, true);
        assert.strictEqual(second.alreadyRegistered, true);
        assert.strictEqual(engine.isSubscriptionExpirationJobRegistered(), true);
    });

    console.log('--- Section D — Regression guards ---');

    await test('TEST 16: Existing D1 subscription flow remains unchanged', () => {
        const checkoutSrc = fs.readFileSync(
            path.join(__dirname, '../src/payments/subscription-checkout.js'),
            'utf8'
        );
        assert.match(checkoutSrc, /async function initiateRenewal/);
        assert.match(checkoutSrc, /async function confirmFromProvider/);
        assert.doesNotMatch(checkoutSrc, /processExpiredSubscriptions/);
    });

    await test('TEST 17: Existing D2 Step 1–9.3 security behavior remains unchanged', () => {
        const paymentJobSrc = fs.readFileSync(
            path.join(__dirname, '../infrastructure/jobs/payment-job.js'),
            'utf8'
        );
        assert.match(paymentJobSrc, /assertNoJobCompletionInjection/);
        assert.match(paymentJobSrc, /enterprisePaymentService\.refundPayment/);

        const pfSrc = fs.readFileSync(
            path.join(__dirname, '../payment-financial-platform.js'),
            'utf8'
        );
        assert.match(pfSrc, /pfWebhookRouter/);
        assert.match(pfSrc, /verifyPfWebhookPayload/);

        const enterpriseSrc = fs.readFileSync(
            path.join(__dirname, '../enterprise-payment-service.js'),
            'utf8'
        );
        assert.match(enterpriseSrc, /isProviderRefundConfirmed/);
        assert.match(enterpriseSrc, /settleEnterpriseRefund/);
    });

    await test('TEST 18: Static audit — no end_date extension or payment completion in expiration engine', () => {
        const engineSrc = fs.readFileSync(
            path.join(__dirname, '../subscription-expiration-engine.js'),
            'utf8'
        );
        assert.doesNotMatch(engineSrc, /end_date\s*=\s*datetime\s*\(\s*'now'/i);
        assert.doesNotMatch(engineSrc, /payment_status\s*=\s*'completed'/i);
        assert.doesNotMatch(engineSrc, /INSERT INTO payments/i);
        assert.doesNotMatch(engineSrc, /user_subscriptions/i);
        assert.match(engineSrc, /WHERE id = \? AND status = 'active'/);
        assert.match(engineSrc, /registerSubscriptionExpirationJob/);
    });

    console.log('\n=== D2 Step 9.4 Test Summary ===');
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
