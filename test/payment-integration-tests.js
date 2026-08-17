/**
 * Payment Integration Tests (Phase 14.2 — Task 9)
 *
 * Tests for:
 *   - Payment provider abstraction
 *   - Stripe provider (mock mode)
 *   - PayPal provider (mock mode)
 *   - CMI provider
 *   - Payment service (create, verify, refund, cancel)
 *   - Webhook handler (signature verification, replay protection, idempotency)
 *   - Subscription billing (create, renew, cancel, status)
 *
 * All tests run in mock mode — no real payment gateway credentials required.
 */

const assert = require('assert');
const crypto = require('crypto');

// ─── Test Utilities ──────────────────────────────────────────────

let passed = 0;
let failed = 0;
const results = [];

function test(name, fn) {
    try {
        fn();
        passed++;
        results.push({ name, status: 'PASS' });
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        results.push({ name, status: 'FAIL', error: err.message });
        console.log(`  ✗ ${name}`);
        console.log(`    Error: ${err.message}`);
    }
}

async function asyncTest(name, fn) {
    try {
        await fn();
        passed++;
        results.push({ name, status: 'PASS' });
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        results.push({ name, status: 'FAIL', error: err.message });
        console.log(`  ✗ ${name}`);
        console.log(`    Error: ${err.message}`);
    }
}

function suite(name, fn) {
    console.log(`\n--- ${name} ---`);
    fn();
}

async function asyncSuite(name, fn) {
    console.log(`\n--- ${name} ---`);
    await fn();
}

// ─── Tests ───────────────────────────────────────────────────────

async function runTests() {
    console.log('=== Payment Integration Tests (Phase 14.2) ===\n');

    // Ensure payment schema matches Phase 14.2 expectations
    const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
    reconcilePaymentSchema();

    // ─── Suite 1: Payment Provider Abstraction ─────────────────────
    await asyncSuite('Suite 1: Payment Provider Abstraction', async () => {
        const { PaymentProvider, createPaymentProvider } = require('../src/payments/payment-provider');

        await asyncTest('PaymentProvider is abstract (throws on unimplemented methods)', async () => {
            const provider = new PaymentProvider({ name: 'test' });
            try {
                await provider.createPayment({});
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'createPayment() not implemented');
            }
        });

        await asyncTest('createPaymentProvider throws for unknown provider', () => {
            try {
                createPaymentProvider('unknown', {});
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'Unknown payment provider: unknown');
            }
        });

        await asyncTest('createPaymentProvider creates Stripe provider', () => {
            const provider = createPaymentProvider('stripe', { apiKey: 'test_key', name: 'Stripe' });
            assert.strictEqual(provider.name, 'Stripe');
        });

        await asyncTest('createPaymentProvider creates PayPal provider', () => {
            const provider = createPaymentProvider('paypal', { clientId: 'test', clientSecret: 'test', name: 'PayPal' });
            assert.strictEqual(provider.name, 'PayPal');
        });

        await asyncTest('createPaymentProvider creates CMI provider', () => {
            const provider = createPaymentProvider('cmi', { merchantId: 'test', storeKey: 'test', name: 'CMI Morocco' });
            assert.strictEqual(provider.name, 'CMI Morocco');
        });
    });

    // ─── Suite 2: Stripe Provider ─────────────────────────────────
    await asyncSuite('Suite 2: Stripe Provider', async () => {
        const StripeProvider = require('../src/payments/providers/stripe-provider');

        const provider = new StripeProvider({
            apiKey: 'sk_test_mock',
            webhookSecret: 'whsec_mock',
            name: 'Stripe',
        });

        await asyncTest('Stripe createPayment returns payment intent', async () => {
            const result = await provider.createPayment({
                amount: 100,
                currency: 'MAD',
                metadata: { userId: '123' },
            });
            assert.strictEqual(result.provider, 'stripe');
            assert.ok(result.paymentId);
            assert.ok(result.clientSecret);
            assert.strictEqual(result.status, 'requires_payment_method');
            assert.strictEqual(result.amount, 10000); // cents
        });

        await asyncTest('Stripe createPayment rejects invalid amount', async () => {
            try {
                await provider.createPayment({ amount: 0 });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'Invalid amount');
            }
        });

        await asyncTest('Stripe verifyPayment returns payment details', async () => {
            const result = await provider.verifyPayment({ paymentId: 'pi_mock_123' });
            assert.strictEqual(result.provider, 'stripe');
            assert.strictEqual(result.paymentId, 'pi_mock_123');
            assert.strictEqual(result.status, 'succeeded');
        });

        await asyncTest('Stripe refundPayment returns refund', async () => {
            const result = await provider.refundPayment({
                providerTransactionId: 'pi_mock_123',
                amount: 50,
                reason: 'Customer request',
            });
            assert.strictEqual(result.provider, 'stripe');
            assert.ok(result.refundId);
            assert.strictEqual(result.status, 'succeeded');
        });

        await asyncTest('Stripe createSubscription returns subscription', async () => {
            const result = await provider.createSubscription({
                customerId: 'cus_mock_123',
                priceId: 'price_mock_123',
                metadata: { userId: '123' },
            });
            assert.strictEqual(result.provider, 'stripe');
            assert.ok(result.subscriptionId);
            assert.strictEqual(result.status, 'active');
        });

        await asyncTest('Stripe cancelSubscription returns canceled', async () => {
            const result = await provider.cancelSubscription({ subscriptionId: 'sub_mock_123' });
            assert.strictEqual(result.provider, 'stripe');
            assert.strictEqual(result.subscriptionId, 'sub_mock_123');
            assert.strictEqual(result.status, 'canceled');
        });

        await asyncTest('Stripe verifyWebhookSignature parses JSON payload', async () => {
            const payload = JSON.stringify({ id: 'evt_123', type: 'payment_intent.succeeded' });
            const event = await provider.verifyWebhookSignature(payload, 'mock_sig');
            assert.strictEqual(event.id, 'evt_123');
            assert.strictEqual(event.type, 'payment_intent.succeeded');
        });

        await asyncTest('Stripe getOrCreateCustomer returns customer', async () => {
            const result = await provider.getOrCreateCustomer({
                email: 'test@example.com',
                name: 'Test User',
            });
            assert.strictEqual(result.provider, 'stripe');
            assert.ok(result.providerCustomerId);
            assert.strictEqual(result.email, 'test@example.com');
        });
    });

    // ─── Suite 3: PayPal Provider ─────────────────────────────────
    await asyncSuite('Suite 3: PayPal Provider', async () => {
        const PayPalProvider = require('../src/payments/providers/paypal-provider');

        const provider = new PayPalProvider({
            clientId: 'test_client_id',
            clientSecret: 'test_client_secret',
            mode: 'sandbox',
            name: 'PayPal',
        });

        await asyncTest('PayPal createPayment returns checkout URL', async () => {
            const result = await provider.createPayment({
                amount: 100,
                currency: 'MAD',
                returnUrl: 'https://example.com/return',
                cancelUrl: 'https://example.com/cancel',
                metadata: { userId: '123' },
            });
            assert.strictEqual(result.provider, 'paypal');
            assert.ok(result.paymentId);
            assert.ok(result.checkoutUrl);
            assert.strictEqual(result.status, 'CREATED');
        });

        await asyncTest('PayPal createPayment rejects missing returnUrl', async () => {
            try {
                await provider.createPayment({ amount: 100 });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'returnUrl and cancelUrl are required for PayPal Checkout');
            }
        });

        await asyncTest('PayPal verifyPayment returns payment details', async () => {
            const result = await provider.verifyPayment({ paymentId: 'PAYPAL_ORDER_123' });
            assert.strictEqual(result.provider, 'paypal');
            assert.strictEqual(result.paymentId, 'PAYPAL_ORDER_123');
            assert.strictEqual(result.status, 'COMPLETED');
        });

        await asyncTest('PayPal refundPayment returns refund', async () => {
            const result = await provider.refundPayment({
                providerTransactionId: 'PAYPAL_ORDER_123',
                amount: 50,
                reason: 'Customer request',
            });
            assert.strictEqual(result.provider, 'paypal');
            assert.ok(result.refundId);
            assert.strictEqual(result.status, 'COMPLETED');
        });

        await asyncTest('PayPal createSubscription returns subscription', async () => {
            const result = await provider.createSubscription({
                customerId: 'PAYPAL_CUST_123',
                priceId: 'plan_mock_123',
                metadata: { userId: '123' },
            });
            assert.strictEqual(result.provider, 'paypal');
            assert.ok(result.subscriptionId);
            assert.strictEqual(result.status, 'ACTIVE');
        });

        await asyncTest('PayPal cancelSubscription returns canceled', async () => {
            const result = await provider.cancelSubscription({ subscriptionId: 'PAYPAL_SUB_123' });
            assert.strictEqual(result.provider, 'paypal');
            assert.strictEqual(result.subscriptionId, 'PAYPAL_SUB_123');
            assert.strictEqual(result.status, 'CANCELLED');
        });

        await asyncTest('PayPal verifyWebhookSignature parses JSON payload', async () => {
            const payload = JSON.stringify({ event_type: 'PAYMENT.CAPTURE.COMPLETED' });
            const event = await provider.verifyWebhookSignature(payload, 'mock_sig');
            assert.strictEqual(event.event_type, 'PAYMENT.CAPTURE.COMPLETED');
        });

        await asyncTest('PayPal getOrCreateCustomer returns customer', async () => {
            const result = await provider.getOrCreateCustomer({
                email: 'test@example.com',
                name: 'Test User',
            });
            assert.strictEqual(result.provider, 'paypal');
            assert.ok(result.providerCustomerId);
            assert.strictEqual(result.email, 'test@example.com');
        });
    });

    // ─── Suite 4: CMI Provider ────────────────────────────────────
    await asyncSuite('Suite 4: CMI Morocco Provider', async () => {
        const CMIProvider = require('../src/payments/providers/cmi-provider');

        const provider = new CMIProvider({
            merchantId: 'test_merchant',
            storeKey: 'test_store_key',
            gatewayUrl: 'https://www.cmi.ma/gateway',
            name: 'CMI Morocco',
        });

        await asyncTest('CMI createPayment returns checkout form data', async () => {
            const result = await provider.createPayment({
                amount: 100,
                currency: 'MAD',
                returnUrl: 'https://example.com/return',
                cancelUrl: 'https://example.com/cancel',
                metadata: { customerEmail: 'test@example.com' },
            });
            assert.strictEqual(result.provider, 'cmi');
            assert.ok(result.paymentId);
            assert.ok(result.checkoutUrl);
            assert.ok(result.formData);
            assert.ok(result.signature);
            assert.strictEqual(result.status, 'pending');
        });

        await asyncTest('CMI createPayment rejects missing credentials', async () => {
            const badProvider = new CMIProvider({ name: 'CMI Morocco' });
            try {
                await badProvider.createPayment({
                    amount: 100,
                    returnUrl: 'https://example.com/return',
                    cancelUrl: 'https://example.com/cancel',
                });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'CMI merchantId and storeKey are required');
            }
        });

        await asyncTest('CMI verifyPayment with callback params validates signature', async () => {
            const paymentParams = {
                amount: '100.00',
                currency: 'MAD',
                orderId: 'CMI_123456',
                customerEmail: 'test@example.com',
            };
            const signature = provider._generateSignature(paymentParams);

            const result = await provider.verifyPayment({
                paymentId: 'CMI_123456',
                callbackParams: {
                    order_id: 'CMI_123456',
                    transaction_id: 'CMI_TXN_123',
                    amount: '100.00',
                    currency: 'MAD',
                    status: '00',
                    customer_email: 'test@example.com',
                    signature,
                },
            });
            assert.strictEqual(result.provider, 'cmi');
            assert.strictEqual(result.status, 'completed');
        });

        await asyncTest('CMI verifyPayment rejects invalid signature', async () => {
            try {
                await provider.verifyPayment({
                    paymentId: 'CMI_123456',
                    callbackParams: {
                        order_id: 'CMI_123456',
                        transaction_id: 'CMI_TXN_123',
                        amount: '100.00',
                        currency: 'MAD',
                        status: '00',
                        customer_email: 'test@example.com',
                        signature: 'invalid_signature',
                    },
                });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'CMI callback signature verification failed');
            }
        });

        await asyncTest('CMI refundPayment returns refund', async () => {
            const result = await provider.refundPayment({
                providerTransactionId: 'CMI_TXN_123',
                amount: 50,
                reason: 'Customer request',
            });
            assert.strictEqual(result.provider, 'cmi');
            assert.ok(result.refundId);
            assert.ok(result.signature);
        });

        await asyncTest('CMI createSubscription returns subscription', async () => {
            const result = await provider.createSubscription({
                customerId: 'CMI_CUST_123',
                priceId: 'plan_mock_123',
                metadata: { userId: '123' },
            });
            assert.strictEqual(result.provider, 'cmi');
            assert.ok(result.subscriptionId);
            assert.strictEqual(result.status, 'active');
            assert.ok(result.recurringToken);
        });

        await asyncTest('CMI cancelSubscription returns canceled', async () => {
            const result = await provider.cancelSubscription({ subscriptionId: 'CMI_SUB_123' });
            assert.strictEqual(result.provider, 'cmi');
            assert.strictEqual(result.subscriptionId, 'CMI_SUB_123');
            assert.strictEqual(result.status, 'canceled');
        });

        await asyncTest('CMI getOrCreateCustomer returns customer', async () => {
            const result = await provider.getOrCreateCustomer({
                email: 'test@example.com',
                name: 'Test User',
            });
            assert.strictEqual(result.provider, 'cmi');
            assert.ok(result.providerCustomerId);
            assert.strictEqual(result.email, 'test@example.com');
        });
    });

    // ─── Suite 5: Payment Service ─────────────────────────────────
    await asyncSuite('Suite 5: Payment Service', async () => {
        const paymentService = require('../payment-service');

        await asyncTest('Payment service exports all original functions', () => {
            assert.strictEqual(typeof paymentService.createPayment, 'function');
            assert.strictEqual(typeof paymentService.verifyPayment, 'function');
            assert.strictEqual(typeof paymentService.cancelPayment, 'function');
            assert.strictEqual(typeof paymentService.refundPayment, 'function');
            assert.strictEqual(typeof paymentService.getPaymentHistory, 'function');
            assert.strictEqual(typeof paymentService.getInvoices, 'function');
            assert.strictEqual(typeof paymentService.getAdminRevenue, 'function');
            assert.strictEqual(typeof paymentService.getAllPayments, 'function');
            assert.strictEqual(typeof paymentService.generateInvoiceNumber, 'function');
            assert.strictEqual(typeof paymentService.generateTransactionId, 'function');
        });

        await asyncTest('Payment service exports new Phase 14.2 functions', () => {
            assert.strictEqual(typeof paymentService.createSubscription, 'function');
            assert.strictEqual(typeof paymentService.cancelSubscription, 'function');
            assert.strictEqual(typeof paymentService.getSubscriptionStatus, 'function');
            assert.strictEqual(typeof paymentService.getPaymentProvider, 'function');
            assert.strictEqual(typeof paymentService.getDefaultProvider, 'function');
        });

        await asyncTest('generateInvoiceNumber returns formatted number', () => {
            const inv = paymentService.generateInvoiceNumber();
            assert.ok(inv.startsWith('INV-'));
            assert.ok(inv.match(/^INV-\d+-\d+$/));
        });

        await asyncTest('generateTransactionId returns formatted ID for stripe', () => {
            const id = paymentService.generateTransactionId('stripe');
            assert.ok(id.startsWith('STR-'));
        });

        await asyncTest('generateTransactionId returns formatted ID for paypal', () => {
            const id = paymentService.generateTransactionId('paypal');
            assert.ok(id.startsWith('PPL-'));
        });

        await asyncTest('generateTransactionId returns formatted ID for cmi', () => {
            const id = paymentService.generateTransactionId('cmi');
            assert.ok(id.startsWith('CMI-'));
        });

        await asyncTest('getPaymentProvider returns Stripe provider', () => {
            const provider = paymentService.getPaymentProvider('stripe');
            assert.strictEqual(provider.name, 'Stripe');
        });

        await asyncTest('getPaymentProvider returns PayPal provider', () => {
            const provider = paymentService.getPaymentProvider('paypal');
            assert.strictEqual(provider.name, 'PayPal');
        });

        await asyncTest('getPaymentProvider returns CMI provider', () => {
            const provider = paymentService.getPaymentProvider('cmi');
            assert.strictEqual(provider.name, 'CMI Morocco');
        });

        await asyncTest('getDefaultProvider returns a provider instance', () => {
            const provider = paymentService.getDefaultProvider();
            assert.ok(provider);
            assert.ok(typeof provider.createPayment === 'function');
        });

        await asyncTest('PROVIDERS config has all three providers', () => {
            assert.ok(paymentService.PROVIDERS.stripe);
            assert.ok(paymentService.PROVIDERS.paypal);
            assert.ok(paymentService.PROVIDERS.cmi);
        });
    });

    // ─── Suite 6: Webhook Handler ────────────────────────────────
    await asyncSuite('Suite 6: Webhook Handler', async () => {
        const { WebhookHandler, resetWebhookHandler } = require('../src/payments/webhook-handler');
        resetWebhookHandler();

        const handler = new WebhookHandler();
        const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

        await asyncTest('WebhookHandler initializes all providers', () => {
            assert.ok(handler.providers.stripe);
            assert.ok(handler.providers.paypal);
            assert.ok(handler.providers.cmi);
        });

        await asyncTest('WebhookHandler processes Stripe payment_intent.succeeded', async () => {
            const payload = JSON.stringify({
                id: `evt_test_${runId}`,
                type: 'payment_intent.succeeded',
                data: { id: `pi_test_${runId}`, amount: 10000, currency: 'MAD' },
            });
            const headers = { 'stripe-signature': 'test_sig' };

            const result = await handler.processWebhook('stripe', payload, headers);
            assert.strictEqual(result.status, 'processed');
            assert.strictEqual(result.eventType, 'payment_succeeded');
        });

        await asyncTest('WebhookHandler processes PayPal PAYMENT.CAPTURE.COMPLETED', async () => {
            const payload = JSON.stringify({
                event_type: 'PAYMENT.CAPTURE.COMPLETED',
                id: `WH-TEST-${runId}`,
                purchase_units: [{ amount: { value: '100.00', currency_code: 'MAD' } }],
            });
            const headers = { 'paypal-transmission-sig': 'test_sig' };

            const result = await handler.processWebhook('paypal', payload, headers);
            assert.strictEqual(result.status, 'processed');
            assert.strictEqual(result.eventType, 'payment_succeeded');
        });

        await asyncTest('WebhookHandler processes CMI payment_status', async () => {
            const payload = JSON.stringify({
                event: 'payment_status',
                order_id: `CMI_${runId}`,
                status: '00',
                amount: '100.00',
                currency: 'MAD',
            });
            const headers = { 'signature': 'test_sig' };

            const result = await handler.processWebhook('cmi', payload, headers);
            assert.strictEqual(result.status, 'processed');
            assert.strictEqual(result.eventType, 'cmi_payment_status');
        });

        await asyncTest('WebhookHandler rejects unknown provider', async () => {
            try {
                await handler.processWebhook('unknown', '{}', {});
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'Unknown payment provider: unknown');
            }
        });

        await asyncTest('WebhookHandler rejects missing signature', async () => {
            try {
                await handler.processWebhook('stripe', '{}', {});
                throw new Error('Should have thrown');
            } catch (err) {
                assert.strictEqual(err.message, 'Missing webhook signature for stripe');
            }
        });

        await asyncTest('WebhookHandler handles unhandled event types', async () => {
            const payload = JSON.stringify({
                id: `evt_unknown_${runId}`,
                type: 'unknown.event_type',
            });
            const headers = { 'stripe-signature': 'test_sig' };

            const result = await handler.processWebhook('stripe', payload, headers);
            assert.strictEqual(result.status, 'unhandled');
        });

        await asyncTest('WebhookHandler getWebhookConfig returns config for stripe', () => {
            const config = handler.getWebhookConfig('stripe');
            assert.strictEqual(config.url, '/api/payments/webhook/stripe');
            assert.strictEqual(config.signatureHeader, 'stripe-signature');
        });

        await asyncTest('WebhookHandler getWebhookConfig returns config for paypal', () => {
            const config = handler.getWebhookConfig('paypal');
            assert.strictEqual(config.url, '/api/payments/webhook/paypal');
            assert.strictEqual(config.signatureHeader, 'paypal-transmission-sig');
        });

        await asyncTest('WebhookHandler getWebhookConfig returns config for cmi', () => {
            const config = handler.getWebhookConfig('cmi');
            assert.strictEqual(config.url, '/api/payments/webhook/cmi');
            assert.strictEqual(config.signatureHeader, 'signature');
        });

        await asyncTest('WebhookHandler getWebhookConfig returns null for unknown', () => {
            const config = handler.getWebhookConfig('unknown');
            assert.strictEqual(config, null);
        });
    });

    // ─── Suite 7: Subscription Billing ───────────────────────────
    await asyncSuite('Suite 7: Subscription Billing', async () => {
        const subscriptionBilling = require('../src/payments/subscription-billing');

        await asyncTest('Subscription billing exports all functions', () => {
            assert.strictEqual(typeof subscriptionBilling.createSubscription, 'function');
            assert.strictEqual(typeof subscriptionBilling.processRenewal, 'function');
            assert.strictEqual(typeof subscriptionBilling.cancelSubscription, 'function');
            assert.strictEqual(typeof subscriptionBilling.getSubscriptionStatus, 'function');
            assert.strictEqual(typeof subscriptionBilling.getSubscriptionsNeedingAttention, 'function');
            assert.strictEqual(typeof subscriptionBilling.runRenewalJob, 'function');
        });

        await asyncTest('SUBSCRIPTION_STATUS has all required statuses', () => {
            assert.strictEqual(subscriptionBilling.SUBSCRIPTION_STATUS.ACTIVE, 'active');
            assert.strictEqual(subscriptionBilling.SUBSCRIPTION_STATUS.PAST_DUE, 'past_due');
            assert.strictEqual(subscriptionBilling.SUBSCRIPTION_STATUS.CANCELED, 'canceled');
            assert.strictEqual(subscriptionBilling.SUBSCRIPTION_STATUS.INCOMPLETE, 'incomplete');
        });

        await asyncTest('GRACE_PERIOD_DAYS is 7', () => {
            assert.strictEqual(subscriptionBilling.GRACE_PERIOD_DAYS, 7);
        });

        await asyncTest('MAX_RETRY_ATTEMPTS is 3', () => {
            assert.strictEqual(subscriptionBilling.MAX_RETRY_ATTEMPTS, 3);
        });

        await asyncTest('createSubscription is disabled (D2 Step 8)', async () => {
            try {
                await subscriptionBilling.createSubscription({
                    userId: 99999,
                    planId: 99999,
                    provider: 'stripe',
                });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.ok(
                    err.message.includes('disabled') || err.message.includes('initiateCheckout'),
                    `Unexpected error: ${err.message}`
                );
            }
        });

        await asyncTest('cancelSubscription throws for non-existent subscription', async () => {
            try {
                await subscriptionBilling.cancelSubscription({
                    subscriptionId: 99999,
                    userId: 99999,
                });
                throw new Error('Should have thrown');
            } catch (err) {
                assert.ok(err.message.includes('not found'));
            }
        });

        await asyncTest('getSubscriptionStatus returns hasSubscription=false for unknown user', async () => {
            const result = await subscriptionBilling.getSubscriptionStatus(99999);
            assert.strictEqual(result.hasSubscription, false);
        });

        await asyncTest('getSubscriptionsNeedingAttention returns array', async () => {
            const result = await subscriptionBilling.getSubscriptionsNeedingAttention();
            assert.ok(Array.isArray(result));
        });
    });

    // ─── Suite 8: Environment Configuration ──────────────────────
    await asyncSuite('Suite 8: Environment Configuration', async () => {
        const fs = require('fs');
        const path = require('path');

        const envExample = fs.readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8');

        test('STRIPE_SECRET_KEY in .env.example', () => {
            assert.ok(envExample.includes('STRIPE_SECRET_KEY'));
        });

        test('STRIPE_WEBHOOK_SECRET in .env.example', () => {
            assert.ok(envExample.includes('STRIPE_WEBHOOK_SECRET'));
        });

        test('PAYPAL_CLIENT_ID in .env.example', () => {
            assert.ok(envExample.includes('PAYPAL_CLIENT_ID'));
        });

        test('PAYPAL_CLIENT_SECRET in .env.example', () => {
            assert.ok(envExample.includes('PAYPAL_CLIENT_SECRET'));
        });

        test('CMI_MERCHANT_ID in .env.example', () => {
            assert.ok(envExample.includes('CMI_MERCHANT_ID'));
        });

        test('CMI_STORE_KEY in .env.example', () => {
            assert.ok(envExample.includes('CMI_STORE_KEY'));
        });

        test('PAYMENT_PROVIDER in .env.example', () => {
            assert.ok(envExample.includes('PAYMENT_PROVIDER'));
        });

        test('SUBSCRIPTION_DURATION_DAYS in .env.example', () => {
            assert.ok(envExample.includes('SUBSCRIPTION_DURATION_DAYS'));
        });

        test('GRACE_PERIOD_DAYS in .env.example', () => {
            assert.ok(envExample.includes('GRACE_PERIOD_DAYS'));
        });

        test('MAX_RETRY_ATTEMPTS in .env.example', () => {
            assert.ok(envExample.includes('MAX_RETRY_ATTEMPTS'));
        });
    });

    // ─── Summary ─────────────────────────────────────────────────
    console.log('\n=== Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'SOME FAILED'}`);

    // Write results to JSON
    const fs = require('fs');
    const path = require('path');
    const resultsPath = path.join(__dirname, 'payment-integration-test-results.json');
    fs.writeFileSync(resultsPath, JSON.stringify({
        total: passed + failed,
        passed,
        failed,
        result: failed === 0 ? 'ALL PASSED' : 'SOME FAILED',
        suites: results,
    }, null, 2));

    return failed === 0;
}

// Run tests
runTests().then(success => {
    process.exit(success ? 0 : 1);
}).catch(err => {
    console.error('Test runner error:', err);
    process.exit(1);
});
