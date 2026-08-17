/**
 * P0 production payment security tests.
 * Run: node test/p0-payment-security-tests.js
 *
 * Does not perform live-money Stripe/PayPal charges.
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_p0_payment_security_test_secret';
process.env.PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID || '';
process.env.CMI_MERCHANT_ID = process.env.CMI_MERCHANT_ID || '';
delete process.env.PAYMENT_ALLOW_MOCK;

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
reconcilePaymentSchema();

const {
    isProductionRuntime,
    isMockProviderId,
    isUsableStripeSecret,
    assertNotMockProviderId,
    assertProductionProviderReady,
    assertProductionMockDisabled
} = require('../src/payments/provider-production-guard');
const { createPaymentProvider } = require('../src/payments/payment-provider');
const StripeProvider = require('../src/payments/providers/stripe-provider');
const PayPalProvider = require('../src/payments/providers/paypal-provider');
const { validateProductionEnv } = require('../src/startup/validate-production-env');
const {
    initiateCheckout,
    confirmFromProvider
} = require('../src/payments/subscription-checkout');
const { WebhookHandler, resetWebhookHandler } = require('../src/payments/webhook-handler');
const paymentService = require('../payment-service');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;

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
    return 927000000 + (process.pid % 1000) * 10000 + userSeq;
}

function signStripePayload(payload, secret, timestamp) {
    const signedPayload = `${timestamp}.${payload}`;
    const sig = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
    return `t=${timestamp},v1=${sig}`;
}

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `P0Pay ${RUN_ID}`, `p0pay_${RUN_ID}_${userId}@test.local`, 'test-hash', 'user');
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM webhook_events WHERE payload LIKE ?').run(`%p0pay_${RUN_ID}%`);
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

function withProductionEnv(fn) {
    const prevEnv = process.env.NODE_ENV;
    const prevAllow = process.env.PAYMENT_ALLOW_MOCK;
    process.env.NODE_ENV = 'production';
    delete process.env.PAYMENT_ALLOW_MOCK;
    return Promise.resolve()
        .then(() => fn())
        .finally(() => {
            process.env.NODE_ENV = prevEnv;
            if (prevAllow === undefined) {
                delete process.env.PAYMENT_ALLOW_MOCK;
            } else {
                process.env.PAYMENT_ALLOW_MOCK = prevAllow;
            }
            resetWebhookHandler();
        });
}

async function run() {
    console.log('\nP0 Payment Security Tests\n');

    const paidPlan = getPaidPlan();
    assert.ok(paidPlan, 'Paid plan must exist for P0 payment tests');

    await test('Test 1: Mock provider in production is rejected', async () => {
        await withProductionEnv(() => {
            assert.strictEqual(isProductionRuntime(), true);
            assert.throws(
                () => createPaymentProvider('stripe', { apiKey: 'sk_test_x' }),
                /PROVIDER_MOCK_DISABLED/
            );
            assert.throws(
                () => new StripeProvider({ apiKey: '', webhookSecret: '' }),
                /PROVIDER_MOCK_DISABLED/
            );
        });
    });

    await test('Test 2: PAYMENT_ALLOW_MOCK=true in production is rejected', async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevAllow = process.env.PAYMENT_ALLOW_MOCK;
        process.env.NODE_ENV = 'production';
        process.env.PAYMENT_ALLOW_MOCK = 'true';
        try {
            assert.throws(
                () => assertProductionMockDisabled(),
                /PAYMENT_ALLOW_MOCK/
            );
            assert.throws(
                () => assertProductionProviderReady('stripe', { apiKey: 'sk_test_' + 'x'.repeat(24) }),
                /PAYMENT_ALLOW_MOCK/
            );
            const envResult = validateProductionEnv({
            env: {
                NODE_ENV: 'production',
                JWT_SECRET: 'x'.repeat(40),
                ALLOWED_ORIGINS: 'https://adnazo.com',
                STRIPE_SECRET_KEY: 'sk_test_' + 'x'.repeat(24),
                STRIPE_WEBHOOK_SECRET: 'whsec_' + 'x'.repeat(24),
                BACKUP_ENCRYPTION_KEY: 'a1'.repeat(32),
                BACKUP_S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
                BACKUP_S3_BUCKET: 'adnazo-backups',
                BACKUP_S3_ACCESS_KEY_ID: 'backup-access-key-id',
                BACKUP_S3_SECRET_ACCESS_KEY: 'backup-secret-access-key',
                PAYMENT_ALLOW_MOCK: 'true'
            },
                strict: true
            });
            assert.strictEqual(envResult.ok, false);
            assert.ok(envResult.errors.some((e) => /PAYMENT_ALLOW_MOCK/.test(e)));
        } finally {
            process.env.NODE_ENV = prevEnv;
            if (prevAllow === undefined) delete process.env.PAYMENT_ALLOW_MOCK;
            else process.env.PAYMENT_ALLOW_MOCK = prevAllow;
        }
    });

    await test('Test 3: pi_mock_* in production is rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            await withProductionEnv(async () => {
                assert.throws(
                    () => assertNotMockProviderId('pi_mock_abc123'),
                    /PROVIDER_MOCK_DISABLED/
                );
                assert.strictEqual(isMockProviderId('re_mock_1'), true);
                assert.strictEqual(isMockProviderId('sub_mock_1'), true);
                const result = await confirmFromProvider({
                    paymentId: checkout.payment.id,
                    providerVerification: {
                        status: 'succeeded',
                        providerTransactionId: 'pi_mock_not_real',
                        amount: Number(paidPlan.price) * 100,
                        currency: paidPlan.currency || 'MAD'
                    }
                });
                assert.strictEqual(result.success, false);
                assert.strictEqual(result.reason, 'PROVIDER_MOCK_DISABLED');
                const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
                assert.notStrictEqual(sub.status, 'active');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 4: Unsigned webhook is rejected', async () => {
        const handler = new WebhookHandler();
        await assert.rejects(
            () => handler.processWebhook('stripe', '{"id":"evt_unsigned"}', {}),
            /Missing webhook signature/
        );
    });

    await test('Test 5: Invalid webhook signature is rejected', async () => {
        const handler = new WebhookHandler();
        const payload = JSON.stringify({ id: 'evt_bad_sig', type: 'payment_intent.succeeded' });
        await assert.rejects(
            () => handler.processWebhook('stripe', payload, { 'stripe-signature': 't=1,v1=deadbeef' }),
            /signature verification failed|signature mismatch/i
        );
    });

    await test('Test 6: Valid provider webhook is accepted', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            resetWebhookHandler();
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe',
                metadata: { p0pay: RUN_ID }
            });
            const handler = new WebhookHandler();
            const payload = JSON.stringify({
                id: `evt_p0_valid_${RUN_ID}_${userId}`,
                type: 'payment_intent.succeeded',
                data: {
                    object: {
                        id: checkout.payment.transaction_id,
                        amount: Math.round(Number(paidPlan.price) * 100),
                        currency: (paidPlan.currency || 'MAD').toLowerCase(),
                        metadata: {
                            paymentId: String(checkout.payment.id),
                            planId: String(paidPlan.id),
                            userId: String(userId),
                            p0pay: RUN_ID
                        }
                    }
                }
            });
            const ts = Math.floor(Date.now() / 1000);
            const sig = signStripePayload(payload, process.env.STRIPE_WEBHOOK_SECRET, ts);
            const result = await handler.processWebhook('stripe', payload, { 'stripe-signature': sig });
            assert.ok(result.status === 'processed' || result.status === 'already_processed');
            const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(checkout.payment.id);
            assert.strictEqual(payment.payment_status, 'completed');
        } finally {
            cleanupUser(userId);
            resetWebhookHandler();
        }
    });

    await test('Test 7: Duplicate webhook does not duplicate entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            resetWebhookHandler();
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe',
                metadata: { p0pay: RUN_ID }
            });
            const handler = new WebhookHandler();
            const eventId = `evt_p0_dup_${RUN_ID}_${userId}`;
            const payload = JSON.stringify({
                id: eventId,
                type: 'payment_intent.succeeded',
                data: {
                    object: {
                        id: checkout.payment.transaction_id,
                        amount: Math.round(Number(paidPlan.price) * 100),
                        currency: (paidPlan.currency || 'MAD').toLowerCase(),
                        metadata: {
                            paymentId: String(checkout.payment.id),
                            planId: String(paidPlan.id),
                            userId: String(userId),
                            p0pay: RUN_ID
                        }
                    }
                }
            });
            const ts = Math.floor(Date.now() / 1000);
            const sig = signStripePayload(payload, process.env.STRIPE_WEBHOOK_SECRET, ts);
            const first = await handler.processWebhook('stripe', payload, { 'stripe-signature': sig });
            const second = await handler.processWebhook('stripe', payload, { 'stripe-signature': sig });
            assert.ok(first.status === 'processed' || first.status === 'already_processed');
            assert.strictEqual(second.status, 'already_processed');
            const subs = db.prepare(
                `SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active'`
            ).all(userId);
            assert.strictEqual(subs.length, 1);
            const payments = db.prepare(
                `SELECT * FROM payments WHERE user_id = ? AND payment_status = 'completed'`
            ).all(userId);
            assert.strictEqual(payments.length, 1);
        } finally {
            cleanupUser(userId);
            resetWebhookHandler();
        }
    });

    await test('Test 8: Client claim of payment success is not trusted', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: { success: true, completed: true }
            });
            assert.strictEqual(result.success, false);
            assert.strictEqual(result.reason, 'provider_not_confirmed');
            const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
            assert.strictEqual(sub.status, 'incomplete');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 9: Client amount manipulation is rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe',
                metadata: { amount: 0.01 }
            });
            assert.strictEqual(Number(checkout.payment.amount), Number(paidPlan.price));
            const spoofAmount = Math.round(Number(paidPlan.price) * 100) + 999;
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: {
                    status: 'succeeded',
                    providerTransactionId: 'pi_test_amount',
                    amount: spoofAmount,
                    currency: paidPlan.currency || 'MAD'
                }
            });
            assert.strictEqual(result.success, false);
            assert.strictEqual(result.reason, 'AMOUNT_MISMATCH');
            const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
            assert.notStrictEqual(sub.status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 10: Client currency manipulation is rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const spoofCurrency = String(paidPlan.currency || 'MAD').toUpperCase() === 'USD' ? 'EUR' : 'USD';
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: {
                    status: 'succeeded',
                    providerTransactionId: 'pi_test_currency',
                    amount: Math.round(Number(paidPlan.price) * 100),
                    currency: spoofCurrency
                }
            });
            assert.strictEqual(result.success, false);
            assert.strictEqual(result.reason, 'CURRENCY_MISMATCH');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 11: Client plan manipulation is rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: {
                    status: 'succeeded',
                    providerTransactionId: 'pi_test_plan',
                    amount: Math.round(Number(paidPlan.price) * 100),
                    currency: paidPlan.currency || 'MAD',
                    metadata: { planId: '999999' }
                }
            });
            assert.strictEqual(result.success, false);
            assert.strictEqual(result.reason, 'PLAN_MISMATCH');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 12: Provider failed payment does not activate subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: { status: 'failed', providerTransactionId: 'pi_test_failed' }
            });
            assert.strictEqual(result.success, false);
            assert.strictEqual(result.reason, 'provider_failed');
            const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
            assert.notStrictEqual(sub.status, 'active');
            const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(checkout.payment.id);
            assert.strictEqual(payment.payment_status, 'failed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 13: Provider successful payment activates entitlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const result = await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: {
                    status: 'succeeded',
                    providerTransactionId: 'pi_test_ok',
                    amount: Math.round(Number(paidPlan.price) * 100),
                    currency: paidPlan.currency || 'MAD',
                    metadata: { planId: String(paidPlan.id), userId: String(userId) }
                }
            });
            assert.strictEqual(result.success, true);
            const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
            assert.strictEqual(sub.status, 'active');
            const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(checkout.payment.id);
            assert.strictEqual(payment.payment_status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 14: Duplicate payment initiation is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const first = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            const second = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            assert.strictEqual(second.payment.id, first.payment.id);
            assert.strictEqual(second.subscription.id, first.subscription.id);
            assert.strictEqual(second.reused, true);
            const pending = db.prepare(
                `SELECT COUNT(*) AS c FROM payments WHERE user_id = ? AND payment_status = 'pending'`
            ).get(userId);
            assert.strictEqual(Number(pending.c), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 15: Refund verification works and is not mock-trusted in production', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const checkout = await initiateCheckout({
                userId,
                planId: paidPlan.id,
                provider: 'stripe'
            });
            await confirmFromProvider({
                paymentId: checkout.payment.id,
                providerVerification: {
                    status: 'succeeded',
                    providerTransactionId: 'pi_test_refund',
                    amount: Math.round(Number(paidPlan.price) * 100),
                    currency: paidPlan.currency || 'MAD'
                }
            });
            const refunded = await paymentService.refundPayment({ paymentId: checkout.payment.id });
            assert.strictEqual(refunded.payment_status, 'refunded');
            const again = await paymentService.refundPayment({ paymentId: checkout.payment.id });
            assert.strictEqual(again.already_refunded, true);
            const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(checkout.subscription.id);
            assert.strictEqual(sub.status, 'cancelled');

            await withProductionEnv(() => {
                assert.throws(
                    () => createPaymentProvider('paypal', { clientId: 'x', clientSecret: 'y' }),
                    /PROVIDER_DISABLED/
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('Test 16: Missing production provider credentials fail closed', async () => {
        const missing = validateProductionEnv({
            env: {
                NODE_ENV: 'production',
                JWT_SECRET: 'x'.repeat(40),
                ALLOWED_ORIGINS: 'https://adnazo.com'
            },
            strict: true
        });
        assert.strictEqual(missing.ok, false);
        assert.ok(missing.errors.some((e) => /STRIPE_SECRET_KEY/.test(e)));
        assert.ok(missing.errors.some((e) => /STRIPE_WEBHOOK_SECRET/.test(e)));

        await withProductionEnv(() => {
            assert.throws(
                () => createPaymentProvider('stripe', {}),
                /PROVIDER_NOT_CONFIGURED|PROVIDER_MOCK_DISABLED/
            );
            assert.ok(!isUsableStripeSecret('sk_test_placeholder'));
            assert.ok(!isUsableStripeSecret(''));
        });
    });

    await test('Stripe official SDK is installed', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
        assert.ok(pkg.dependencies.stripe, 'stripe must be in package.json dependencies');
        const Stripe = require('stripe');
        assert.ok(typeof Stripe === 'function' || typeof Stripe === 'object');
    });

    await test('PayPal is disabled in production including webhooks', async () => {
        await withProductionEnv(async () => {
            const paypal = new PayPalProvider({ clientId: 'id', clientSecret: 'secret' });
            await assert.rejects(() => paypal.createPayment({
                amount: 10,
                currency: 'MAD',
                returnUrl: 'https://example.com/r',
                cancelUrl: 'https://example.com/c'
            }), /PROVIDER_DISABLED/);
            await assert.rejects(
                () => paypal.verifyWebhookSignature('{"id":"evt"}', 'sig'),
                /PROVIDER_DISABLED/
            );
        });
    });

    console.log(`\nTotal:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
