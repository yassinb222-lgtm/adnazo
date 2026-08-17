/**
 * D2 Step 9.2 — PF webhook security tests
 *
 * Run: node test/d2-step9-2-pf-webhook-security-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step92_pf_webhook_secret';

const { db } = require('../db');
const paymentFinancialPlatform = require('../payment-financial-platform');
const { pfWebhookRouter, processVerifiedPfWebhook } = paymentFinancialPlatform;

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;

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

function signStripePayload(payload, secret, timestamp) {
    const signedPayload = `${timestamp}.${payload}`;
    const sig = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
    return `t=${timestamp},v1=${sig}`;
}

function buildPfWebhookApp() {
    const app = express();
    app.use('/api/payments/webhook/pf', pfWebhookRouter);
    return app;
}

function buildLegacyPfApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', paymentFinancialPlatform);
    return app;
}

function requestApp(app, method, path, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            const isRaw = Buffer.isBuffer(body);
            const payload = isRaw ? body : (body != null ? JSON.stringify(body) : null);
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
            req.on('error', (err) => {
                server.close();
                reject(err);
            });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function insertPfTxn({ reference, amount = 100, gateway = 'stripe', status = 'pending', userId = 1 }) {
    db.prepare(
        `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
         VALUES (?, ?, 'MAD', ?, ?, ?)`
    ).run(userId, amount, gateway, status, reference);
}

function txnStatus(reference) {
    return db.prepare('SELECT status FROM pf_payment_transactions WHERE reference = ?').get(reference)?.status;
}

function ledgerCount(reference) {
    return db.prepare(
        "SELECT COUNT(*) AS c FROM pf_ledger_entries WHERE description LIKE ?"
    ).get(`%${reference}%`)?.c || 0;
}

function cleanupPf(reference) {
    db.prepare('DELETE FROM pf_ledger_entries WHERE description LIKE ?').run(`%${reference}%`);
    db.prepare('DELETE FROM payment_webhooks WHERE payload LIKE ?').run(`%${reference}%`);
    db.prepare('DELETE FROM webhook_events WHERE event_id LIKE ?').run(`%${reference}%`);
    db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
}

function makeSignedStripeEvent({ eventId, eventType, reference, amount, secret }) {
    const payloadObj = {
        id: eventId,
        type: eventType,
        event_type: eventType,
        payload: { reference, amount }
    };
    const payload = JSON.stringify(payloadObj);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signStripePayload(payload, secret, timestamp);
    return { payload, signature, payloadObj };
}

async function run() {
    console.log('\n=== D2 Step 9.2 — PF Webhook Security Tests ===\n');

    const pfApp = buildPfWebhookApp();
    const legacyApp = buildLegacyPfApp();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    console.log('--- Section A — Unsigned legacy endpoint blocked ---');

    await test('TEST 1: Legacy unsigned POST /api/payments/webhook rejected', async () => {
        const ref = `legacy-unsigned-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const res = await requestApp(legacyApp, 'POST', '/api/payments/webhook', {}, {
                event_type: 'payment_succeeded',
                payload: { reference: ref }
            });
            assert.strictEqual(res.status, 403);
            assert.strictEqual(txnStatus(ref), 'pending');
            assert.strictEqual(ledgerCount(ref), 0);
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 2: Unauthenticated attacker cannot complete payment via legacy endpoint', async () => {
        const ref = `legacy-attack-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const res = await requestApp(legacyApp, 'POST', '/api/payments/webhook', {}, {
                event_type: 'payment_succeeded',
                payload: { reference: ref }
            });
            assert.ok(res.status >= 400);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    console.log('\n--- Section B — Signature verification ---');

    await test('TEST 3: Missing signature rejected', async () => {
        const ref = `nosig-${RUN_ID}`;
        insertPfTxn({ reference: ref });
        try {
            const payload = JSON.stringify({
                id: `evt_${RUN_ID}_nosig`,
                event_type: 'payment_succeeded',
                payload: { reference: ref, amount: 100 }
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {}, Buffer.from(payload));
            assert.strictEqual(res.status, 401);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 4: Invalid signature rejected', async () => {
        const ref = `badsig-${RUN_ID}`;
        insertPfTxn({ reference: ref });
        try {
            const { payload } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_badsig`,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': 't=1,v1=deadbeef'
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 401);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 5: Malformed signature rejected', async () => {
        const ref = `malsig-${RUN_ID}`;
        insertPfTxn({ reference: ref });
        try {
            const payload = JSON.stringify({
                id: `evt_${RUN_ID}_malsig`,
                event_type: 'payment_succeeded',
                payload: { reference: ref, amount: 100 }
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': 'not-a-valid-header'
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 401);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 6: Valid signature accepted and completes payment', async () => {
        const ref = `valid-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_valid`,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 201);
            assert.strictEqual(txnStatus(ref), 'completed');
            const ledgerRows = db.prepare(
                "SELECT COUNT(*) AS c FROM pf_ledger_entries WHERE description LIKE 'Webhook payment %'"
            ).get().c;
            assert.ok(ledgerRows >= 1);
        } finally {
            cleanupPf(ref);
        }
    });

    console.log('\n--- Section C — Reference / provider validation ---');

    await test('TEST 7: Forged transaction reference rejected with no DB mutation', async () => {
        const ref = `real-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_forgedref`,
                eventType: 'payment_succeeded',
                reference: 'nonexistent-ref-999',
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 404);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 8: Mismatched provider rejected', async () => {
        const ref = `prov-mismatch-${RUN_ID}`;
        insertPfTxn({ reference: ref, gateway: 'stripe', status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_provmis`,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret: process.env.STRIPE_WEBHOOK_SECRET
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/paypal', {
                'paypal-transmission-sig': signature
            }, Buffer.from(payload));
            assert.ok(res.status === 401 || res.status === 400);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 9: Mismatched amount rejected', async () => {
        const ref = `amt-mismatch-${RUN_ID}`;
        insertPfTxn({ reference: ref, amount: 100, status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_amtmis`,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 999,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 400);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 10: Invalid event type rejected', async () => {
        const ref = `bad-event-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_badevt`,
                eventType: 'totally_unknown_event',
                reference: ref,
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 400);
            assert.strictEqual(txnStatus(ref), 'pending');
        } finally {
            cleanupPf(ref);
        }
    });

    console.log('\n--- Section D — Idempotency & terminal states ---');

    await test('TEST 11: Duplicate event is idempotent', async () => {
        const ref = `dup-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const eventId = `evt_${RUN_ID}_dup`;
            const { payload, signature } = makeSignedStripeEvent({
                eventId,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret
            });
            const headers = { 'stripe-signature': signature };
            const first = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            const second = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            assert.strictEqual(first.status, 201);
            assert.strictEqual(second.status, 200);
            assert.strictEqual(second.json.data.status, 'already_processed');
            assert.strictEqual(txnStatus(ref), 'completed');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 12: Replay cannot duplicate settlement / ledger', async () => {
        const ref = `replay-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const eventId = `evt_${RUN_ID}_replay`;
            const { payload, signature } = makeSignedStripeEvent({
                eventId,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret
            });
            const headers = { 'stripe-signature': signature };
            await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            const ledgerAfterFirst = ledgerCount(ref);
            await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            assert.strictEqual(ledgerCount(ref), ledgerAfterFirst);
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 13: Failed payment cannot be promoted to completed', async () => {
        const ref = `failed-term-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'failed' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_failedterm`,
                eventType: 'payment_succeeded',
                reference: ref,
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 409);
            assert.strictEqual(txnStatus(ref), 'failed');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 14: Refunded payment webhook is idempotent on refund_created', async () => {
        const ref = `refunded-idem-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'completed' });
        try {
            const eventId = `evt_${RUN_ID}_refund`;
            const body = {
                id: eventId,
                event_type: 'refund_created',
                payload: { reference: ref, amount: 100 }
            };
            const payload = JSON.stringify(body);
            const timestamp = Math.floor(Date.now() / 1000);
            const signature = signStripePayload(payload, secret, timestamp);
            const headers = { 'stripe-signature': signature };
            const first = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            const second = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', headers, Buffer.from(payload));
            assert.strictEqual(first.status, 201);
            assert.strictEqual(txnStatus(ref), 'refunded');
            assert.strictEqual(second.status, 200);
        } finally {
            cleanupPf(ref);
        }
    });

    console.log('\n--- Section E — Cross-system regression smoke ---');

    await test('TEST 15: Rejected webhook performs no DB mutation', async () => {
        const ref = `no-mut-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        const before = db.prepare('SELECT COUNT(*) AS c FROM pf_payment_transactions WHERE status = ?').get('completed').c;
        try {
            const payload = JSON.stringify({
                id: `evt_${RUN_ID}_nomut`,
                event_type: 'payment_succeeded',
                payload: { reference: ref, amount: 100 }
            });
            await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {}, Buffer.from(payload));
            assert.strictEqual(txnStatus(ref), 'pending');
            const after = db.prepare('SELECT COUNT(*) AS c FROM pf_payment_transactions WHERE status = ?').get('completed').c;
            assert.strictEqual(before, after);
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 16: Valid provider event changes DB correctly (failed event)', async () => {
        const ref = `fail-event-${RUN_ID}`;
        insertPfTxn({ reference: ref, status: 'pending' });
        try {
            const { payload, signature } = makeSignedStripeEvent({
                eventId: `evt_${RUN_ID}_failevt`,
                eventType: 'payment_failed',
                reference: ref,
                amount: 100,
                secret
            });
            const res = await requestApp(pfApp, 'POST', '/api/payments/webhook/pf/stripe', {
                'stripe-signature': signature
            }, Buffer.from(payload));
            assert.strictEqual(res.status, 201);
            assert.strictEqual(txnStatus(ref), 'failed');
        } finally {
            cleanupPf(ref);
        }
    });

    await test('TEST 17: D1 webhook handler still rejects missing signature', async () => {
        const { WebhookHandler } = require('../src/payments/webhook-handler');
        const handler = new WebhookHandler();
        await assert.rejects(
            () => handler.processWebhook('stripe', '{}', {}),
            /Missing webhook signature for stripe/
        );
    });

    await test('TEST 18: D2 Step 9.1 enterprise refund remains provider-gated', async () => {
        const enterprisePaymentService = require('../enterprise-payment-service');
        const userId = 893100000 + (process.pid % 1000);
        db.prepare(
            `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
             VALUES (?, 'S92', ?, 'hash', 'user')`
        ).run(userId, `s92_${RUN_ID}@test.local`);
        const created = enterprisePaymentService.createPayment({
            userId, amount: 10, currency: 'USD', provider: 'stripe'
        });
        db.prepare(`UPDATE payment_transactions SET status = 'completed' WHERE id = ?`).run(created.id);
        try {
            const paymentProvider = require('../src/payments/payment-provider');
            const original = paymentProvider.createPaymentProvider;
            paymentProvider.createPaymentProvider = (name, config) => {
                const instance = original(name, config);
                return {
                    ...instance,
                    refundPayment: async () => ({ status: 'pending', refundId: 're_pending' })
                };
            };
            try {
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(result.success, false);
                assert.strictEqual(
                    db.prepare('SELECT status FROM payment_transactions WHERE id = ?').get(created.id).status,
                    'completed'
                );
            } finally {
                paymentProvider.createPaymentProvider = original;
            }
        } finally {
            db.prepare('DELETE FROM refunds WHERE transaction_id = ?').run(created.id);
            db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
            db.prepare('DELETE FROM users WHERE id = ?').run(userId);
        }
    });

    console.log('\n' + '='.repeat(50));
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(failed === 0 ? 'Result: ALL PASSED' : 'Result: FAILURES');
    process.exit(failed > 0 ? 1 : 0);
}

run();
