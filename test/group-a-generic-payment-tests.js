/**
 * Group A2 — generic/wallet payment amount security.
 * Canonical subscription checkout is not modified.
 * Run: node test/group-a-generic-payment-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const paymentRoutes = require('../src/modules/payment/payment-routes');
const walletRoutes = require('../src/modules/payment/wallet-routes');
const enterprisePaymentService = require('../enterprise-payment-service');
const { DISABLED_CODE } = require('../src/payments/generic-payment-guard');
const { assertProductionMockDisabled } = require('../src/payments/provider-production-guard');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];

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
    return 941000000 + (process.pid % 1000) * 10000 + userSeq;
}

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(userId, `GApay ${RUN_ID}`, `gapay_${RUN_ID}_${userId}@test.local`, 'test-hash', 'user');
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `gapay_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', paymentRoutes);
    app.use('/api', walletRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const payload = body == null ? null : JSON.stringify(body);
            const reqHeaders = { ...headers };
            if (payload) {
                reqHeaders['Content-Type'] = 'application/json';
                reqHeaders['Content-Length'] = Buffer.byteLength(payload);
            }
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers: reqHeaders
            }, (res) => {
                const chunks = [];
                res.on('data', (c) => chunks.push(c));
                res.on('end', () => {
                    const text = Buffer.concat(chunks).toString('utf8');
                    let json = null;
                    try { json = text ? JSON.parse(text) : null; } catch (_) { json = null; }
                    server.close(() => resolve({ status: res.statusCode, body: text, json }));
                });
            });
            req.on('error', (err) => server.close(() => reject(err)));
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function withProductionEnv(fn) {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
        return await fn();
    } finally {
        process.env.NODE_ENV = prev;
    }
}

async function run() {
    console.log('\nGroup A generic/wallet payment security\n');
    const app = buildApp();

    await test('production disables POST /api/payments/create regardless of client amount', async () => {
        const userId = nextUserId();
        createUser(userId);
        await withProductionEnv(async () => {
            const res = await requestApp(app, 'POST', '/api/payments/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 1, currency: 'MAD', status: 'completed', plan_id: 999 });
            assert.strictEqual(res.status, 403, res.body);
            assert.strictEqual(res.json.code, DISABLED_CODE);
        });
        const count = db.prepare(
            'SELECT COUNT(*) AS n FROM payment_transactions WHERE user_id = ?'
        ).get(userId).n;
        assert.strictEqual(Number(count), 0);
    });

    await test('production disables wallet deposit for manipulated amount/currency', async () => {
        const userId = nextUserId();
        createUser(userId);
        await withProductionEnv(async () => {
            const res = await requestApp(app, 'POST', '/api/wallet/deposit', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 999999, currency: 'USD', status: 'completed' });
            assert.strictEqual(res.status, 403, res.body);
            assert.strictEqual(res.json.code, DISABLED_CODE);
        });
    });

    await test('client status cannot complete a generic payment in test runtime', async () => {
        const userId = nextUserId();
        createUser(userId);
        assert.throws(
            () => enterprisePaymentService.createPayment({
                userId,
                amount: 10,
                currency: 'MAD',
                provider: 'stripe',
                status: 'completed',
                success: true
            }),
            /Client cannot/
        );
    });

    await test('manipulated plan/product identifier cannot create a production generic charge', async () => {
        const userId = nextUserId();
        createUser(userId);
        await withProductionEnv(async () => {
            const res = await requestApp(app, 'POST', '/api/payments/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 5, currency: 'MAD', plan_id: 1, product_id: 1, metadata: { planId: 1 } });
            assert.strictEqual(res.status, 403, res.body);
        });
    });

    await test('unauthorized user cannot credit another wallet', async () => {
        const ownerId = nextUserId();
        const otherId = nextUserId();
        createUser(ownerId);
        createUser(otherId);
        const deposit = enterprisePaymentService.depositFunds(ownerId, 25, 'MAD', '', 'stripe', {});
        await assert.rejects(
            () => enterprisePaymentService.confirmDeposit(otherId, deposit.reference),
            /not found|Not authorized|Deposit not found/i
        );
        const ownerWallet = enterprisePaymentService.getWallet(ownerId);
        const otherWallet = enterprisePaymentService.getWallet(otherId);
        assert.ok(Number(ownerWallet.balance) === 0 || Number(ownerWallet.balance) < 25);
        assert.ok(Number(otherWallet.balance) === 0 || Number(otherWallet.balance) < 25);
    });

    await test('duplicate confirmDeposit is idempotent and does not double-credit', async () => {
        const userId = nextUserId();
        createUser(userId);
        const payment = enterprisePaymentService.createPayment({
            userId,
            amount: 15,
            currency: 'MAD',
            provider: 'stripe'
        });
        db.prepare(
            `UPDATE payment_transactions SET status = 'completed' WHERE transaction_id = ?`
        ).run(payment.transaction_id);
        const wallet = enterprisePaymentService.getWallet(userId);
        db.prepare(
            `INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
             VALUES (?, ?, 'deposit', ?, ?, 'pending', ?)`
        ).run(userId, wallet.id, 15, wallet.balance, payment.transaction_id);

        const first = await enterprisePaymentService.confirmDeposit(userId, payment.transaction_id);
        const second = await enterprisePaymentService.confirmDeposit(userId, payment.transaction_id);
        assert.strictEqual(first.success, true);
        assert.strictEqual(second.already_credited, true);
        const after = enterprisePaymentService.getWallet(userId);
        assert.strictEqual(Number(after.balance), Number(wallet.balance) + 15);
    });

    await test('provider amount mismatch does not credit a larger client amount', async () => {
        const userId = nextUserId();
        createUser(userId);
        const payment = enterprisePaymentService.createPayment({
            userId,
            amount: 10,
            currency: 'MAD',
            provider: 'stripe'
        });
        const wallet = enterprisePaymentService.getWallet(userId);
        db.prepare(
            `INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
             VALUES (?, ?, 'deposit', ?, ?, 'pending', ?)`
        ).run(userId, wallet.id, 9999, wallet.balance, payment.transaction_id);
        db.prepare(
            `UPDATE payment_transactions SET status = 'completed' WHERE transaction_id = ?`
        ).run(payment.transaction_id);

        await assert.rejects(
            () => enterprisePaymentService.confirmDeposit(userId, payment.transaction_id),
            /does not match payment/
        );
        const after = enterprisePaymentService.getWallet(userId);
        assert.strictEqual(Number(after.balance), Number(wallet.balance));
    });

    await test('production mock provider remains rejected', async () => {
        await withProductionEnv(() => {
            process.env.PAYMENT_ALLOW_MOCK = 'true';
            try {
                assert.throws(() => assertProductionMockDisabled(), /PAYMENT_ALLOW_MOCK/);
            } finally {
                delete process.env.PAYMENT_ALLOW_MOCK;
            }
        });
    });

    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }

    console.log(`\nGroup A generic payment results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
