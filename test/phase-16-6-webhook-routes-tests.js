/**
 * Phase 16.6 — Webhook route mounting tests
 */
const assert = require('assert');
const express = require('express');
const http = require('http');
const crypto = require('crypto');

process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';
process.env.JWT_SECRET = 'webhook-route-test-secret-minimum-32-chars';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_webhook_route_test_secret';

let passed = 0;
let failed = 0;

function test(name, fn) {
    return Promise.resolve(fn()).then(() => {
        passed++;
        console.log(`  ✓ ${name}`);
    }).catch((err) => {
        failed++;
        console.error(`  ✗ ${name}: ${err.message}`);
    });
}

function requestApp(app, method, path, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            const opts = {
                hostname: '127.0.0.1',
                port,
                path,
                method,
                headers
            };
            const req = http.request(opts, (res) => {
                let data = '';
                res.on('data', (c) => { data += c; });
                res.on('end', () => {
                    server.close();
                    resolve({ status: res.statusCode, body: data });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            if (body) req.write(body);
            req.end();
        });
    });
}

function sign(payload, secret, ts) {
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
    return `t=${ts},v1=${sig}`;
}

async function run() {
    console.log('\nPhase 16.6 — Webhook Route Tests\n');
    const webhookRoutes = require('../src/modules/payment/webhook-routes');
    const app = express();
    app.use('/api/payments/webhook', webhookRoutes);

    await test('GET /api/payments/webhook/health returns 200', async () => {
        const r = await requestApp(app, 'GET', '/api/payments/webhook/health');
        assert.strictEqual(r.status, 200);
        assert.ok(r.body.includes('stripe'));
    });

    await test('POST /stripe rejects missing signature', async () => {
        const r = await requestApp(app, 'POST', '/api/payments/webhook/stripe', {
            'Content-Type': 'application/json'
        }, '{}');
        assert.strictEqual(r.status, 400);
    });

    await test('POST /stripe accepts valid HMAC signature', async () => {
        const payload = JSON.stringify({ id: 'evt_route', type: 'payment_intent.succeeded', data: {} });
        const ts = Math.floor(Date.now() / 1000);
        const sig = sign(payload, process.env.STRIPE_WEBHOOK_SECRET, ts);
        const r = await requestApp(app, 'POST', '/api/payments/webhook/stripe', {
            'Content-Type': 'application/json',
            'stripe-signature': sig
        }, payload);
        assert.ok([200, 422].includes(r.status));
    });

    console.log(`\n${passed} passed, ${failed} failed\n`);
    if (failed) process.exit(1);
}

run();
