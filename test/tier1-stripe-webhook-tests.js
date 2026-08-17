/**
 * Phase 16.5 — Stripe Webhook Signature Validation Tests (CI)
 */
const assert = require('assert');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';
process.env.STRIPE_SECRET_KEY = '';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_ci_test_webhook_secret_32chars';

let passed = 0;
let failed = 0;

function test(name, fn) {
    return Promise.resolve()
        .then(() => fn())
        .then(() => {
            passed++;
            console.log(`  ✓ ${name}`);
        })
        .catch((err) => {
            failed++;
            console.error(`  ✗ ${name}: ${err.message}`);
        });
}

function signStripePayload(payload, secret, timestamp) {
    const signedPayload = `${timestamp}.${payload}`;
    const sig = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
    return `t=${timestamp},v1=${sig}`;
}

async function run() {
    console.log('\nPhase 16.5 — Stripe Webhook Signature Tests\n');

    const { WebhookHandler } = require('../src/payments/webhook-handler');
    const StripeProvider = require('../src/payments/providers/stripe-provider');

    await test('WebhookHandler rejects Stripe webhook without signature', async () => {
        const handler = new WebhookHandler();
        try {
            await handler.processWebhook('stripe', '{}', {});
            throw new Error('Expected rejection');
        } catch (err) {
            assert.strictEqual(err.message, 'Missing webhook signature for stripe');
        }
    });

    await test('WebhookHandler getWebhookConfig exposes stripe signature header', () => {
        const handler = new WebhookHandler();
        const config = handler.getWebhookConfig('stripe');
        assert.strictEqual(config.url, '/api/payments/webhook/stripe');
        assert.strictEqual(config.signatureHeader, 'stripe-signature');
    });

    await test('StripeProvider mock mode parses valid JSON payload with signature present', async () => {
        const provider = new StripeProvider({ apiKey: '', webhookSecret: '' });
        const payload = JSON.stringify({ id: 'evt_test', type: 'payment_intent.succeeded' });
        const event = await provider.verifyWebhookSignature(payload, 'test_sig');
        assert.strictEqual(event.id, 'evt_test');
    });

    await test('StripeProvider mock mode rejects invalid JSON payload', async () => {
        const provider = new StripeProvider({ apiKey: '', webhookSecret: '' });
        try {
            await provider.verifyWebhookSignature('not-json', 'test_sig');
            throw new Error('Expected rejection');
        } catch (err) {
            assert.strictEqual(err.message, 'Invalid webhook payload');
        }
    });

    await test('StripeProvider verifies HMAC signature when webhook secret is set', async () => {
        const secret = 'whsec_test_signing_secret_value';
        const provider = new StripeProvider({ apiKey: '', webhookSecret: secret });
        const payload = JSON.stringify({
            id: 'evt_signed',
            type: 'payment_intent.succeeded',
            data: { object: { id: 'pi_123' } }
        });
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = signStripePayload(payload, secret, timestamp);
        const event = await provider.verifyWebhookSignature(payload, signature);
        assert.strictEqual(event.id, 'evt_signed');
    });

    await test('StripeProvider rejects tampered payload signature', async () => {
        const secret = 'whsec_test_signing_secret_value';
        const provider = new StripeProvider({ apiKey: '', webhookSecret: secret });
        const payload = JSON.stringify({ id: 'evt_tampered', type: 'payment_intent.succeeded' });
        const timestamp = Math.floor(Date.now() / 1000);
        const badSignature = signStripePayload('{"id":"evt_other"}', secret, timestamp);
        try {
            await provider.verifyWebhookSignature(payload, badSignature);
            throw new Error('Expected rejection');
        } catch (err) {
            assert.ok(err.message.includes('Webhook signature verification failed'));
        }
    });

    await test('WebhookHandler stripe provider verifies signed payload end-to-end', async () => {
        const handler = new WebhookHandler();
        const payload = JSON.stringify({
            id: 'evt_ci_001',
            type: 'payment_intent.succeeded',
            data: { id: 'pi_ci_001', amount: 5000, currency: 'MAD' }
        });
        const secret = process.env.STRIPE_WEBHOOK_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const signature = signStripePayload(payload, secret, timestamp);
        const event = await handler.providers.stripe.verifyWebhookSignature(payload, signature);
        assert.strictEqual(event.id, 'evt_ci_001');
        assert.strictEqual(event.type, 'payment_intent.succeeded');
    });

    console.log(`\n${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
