/**
 * D2 Step 9.1 — Enterprise refund hardening tests
 *
 * Run: node test/d2-step9-1-enterprise-refund-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step91_test_secret';

const { db } = require('../db');
const enterprisePaymentService = require('../enterprise-payment-service');
const { generateJWT } = require('../src/security');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerRefundMock = { status: 'succeeded', refundId: 're_test_mock' };
let providerRefundError = null;

function nextUserId() {
    userSeq += 1;
    return 893000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S91 ${RUN_ID}`, `d2s91_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s91_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function loadTxnById(id) {
    return db.prepare('SELECT * FROM payment_transactions WHERE id = ?').get(id);
}

function loadRefund(refundId) {
    return db.prepare('SELECT * FROM refunds WHERE id = ?').get(refundId);
}

function walletBalance(userId) {
    const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return row ? Number(row.balance) : 0;
}

function countWalletRefunds(userId, refundId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM wallet_transactions
         WHERE user_id = ? AND reference = ? AND status = 'completed'`
    ).get(userId, `REFUND-${refundId}`).c;
}

function withProviderMocks(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async (params) => {
                if (providerRefundError) throw providerRefundError;
                return providerVerifyMock;
            },
            refundPayment: async (params) => {
                if (providerRefundError) throw providerRefundError;
                return typeof providerRefundMock === 'function'
                    ? providerRefundMock(params)
                    : providerRefundMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerRefundError = null;
        providerVerifyMock = { status: 'succeeded' };
        providerRefundMock = { status: 'succeeded', refundId: 're_test_mock' };
    });
}

async function completeEnterprisePayment(userId, created) {
    await withProviderMocks(async () => {
        await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
    });
}

function buildPaymentApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/payment/payment-routes'));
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
            req.on('error', (err) => {
                server.close();
                reject(err);
            });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function run() {
    console.log('\n=== D2 Step 9.1 — Enterprise Refund Hardening Tests ===\n');

    const app = buildPaymentApp();

    // ── A — Route auth ──
    console.log('--- Section A — Route authentication ---');

    await test('TEST 1: Unauthenticated refund rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/payments/refund', {}, {
            payment_id: 1
        });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 2: Authenticated owner can initiate refund (provider success completes)', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 25, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            const beforeWallet = walletBalance(userId);

            await withProviderMocks(async () => {
                const res = await requestApp(app, 'POST', '/api/payments/refund', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { transaction_id: created.transaction_id, reason: 'test' });

                assert.strictEqual(res.status, 200);
                assert.strictEqual(res.json.success, true);
                assert.strictEqual(res.json.status, 'completed');
                assert.strictEqual(loadTxnById(created.id).status, 'refunded');
                assert.strictEqual(loadRefund(res.json.refund_id).status, 'completed');
                assert.ok(walletBalance(userId) > beforeWallet);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: Cross-user refund rejected', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const created = enterprisePaymentService.createPayment({
                userId: owner, amount: 15, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(owner, created);

            const res = await requestApp(app, 'POST', '/api/payments/refund', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { transaction_id: created.transaction_id });

            assert.strictEqual(res.status, 404);
            assert.strictEqual(loadTxnById(created.id).status, 'completed');
            assert.strictEqual(
                db.prepare("SELECT COUNT(*) AS c FROM refunds WHERE transaction_id = ?").get(created.id).c,
                0
            );
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 4: Client user_id cannot override ownership', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const created = enterprisePaymentService.createPayment({
                userId: owner, amount: 12, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(owner, created);

            const res = await requestApp(app, 'POST', '/api/payments/refund', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { transaction_id: created.transaction_id, user_id: owner });

            assert.strictEqual(res.status, 403);
            assert.strictEqual(loadTxnById(created.id).status, 'completed');
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 5: Client status cannot force completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 20, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            providerRefundMock = { status: 'pending', refundId: 're_pending' };
            const res = await requestApp(app, 'POST', '/api/payments/refund', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {
                transaction_id: created.transaction_id,
                status: 'completed',
                success: true
            });

            assert.ok(res.status === 400 || res.status === 202);
            if (res.status === 202) {
                assert.notStrictEqual(loadTxnById(created.id).status, 'refunded');
            }
        } finally {
            cleanupUser(userId);
        }
    });

    // ── B — Lifecycle ──
    console.log('\n--- Section B — Refund lifecycle ---');

    await test('TEST 6: Refund starts pending when provider is non-terminal', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 30, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                providerRefundMock = { status: 'pending', refundId: 're_pending_1' };
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id,
                    reason: 'pending test'
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadRefund(result.refund_id).status, 'pending');
                assert.strictEqual(loadTxnById(created.id).status, 'completed');
                assert.strictEqual(walletBalance(userId), 0);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Provider success completes refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 40, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                providerRefundMock = { status: 'succeeded', refundId: 're_ok_1' };
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id
                });
                assert.strictEqual(result.status, 'completed');
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadRefund(result.refund_id).status, 'completed');
                assert.strictEqual(loadTxnById(created.id).status, 'refunded');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Provider pending leaves refund pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 18, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                providerRefundMock = { status: 'processing', refundId: 're_proc' };
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    transactionId: created.transaction_id
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadRefund(result.refund_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Provider failure does not complete refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 22, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                providerRefundMock = { status: 'failed', refundId: 're_fail' };
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id
                });
                assert.strictEqual(result.status, 'failed');
                assert.strictEqual(loadRefund(result.refund_id).status, 'failed');
                assert.strictEqual(loadTxnById(created.id).status, 'completed');
                assert.strictEqual(walletBalance(userId), 0);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Unknown payment cannot create fake completed refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await assert.rejects(
                () => enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: 999999991
                }),
                /not found/i
            );
            assert.strictEqual(
                db.prepare("SELECT COUNT(*) AS c FROM refunds WHERE user_id = ?").get(userId).c,
                0
            );
        } finally {
            cleanupUser(userId);
        }
    });

    // ── C — Terminal / idempotency ──
    console.log('\n--- Section C — Terminal states & idempotency ---');

    await test('TEST 11: Already refunded payment returns already_refunded', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 35, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                const second = await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                assert.strictEqual(second.already_refunded, true);
                assert.strictEqual(
                    db.prepare("SELECT COUNT(*) AS c FROM refunds WHERE transaction_id = ? AND status = 'completed'").get(created.id).c,
                    1
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Terminal failed refund cannot be promoted via API re-call without new pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 16, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                providerRefundMock = { status: 'failed', refundId: 're_term_fail' };
                await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                providerRefundMock = { status: 'succeeded', refundId: 're_retry' };
                const retry = await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                assert.strictEqual(retry.status, 'completed');
                assert.strictEqual(loadTxnById(created.id).status, 'refunded');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Duplicate verification is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 28, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                const first = await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                const second = await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                assert.strictEqual(second.already_refunded, true);
                assert.strictEqual(countWalletRefunds(userId, first.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Concurrent verification produces one completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 33, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                const results = await Promise.all([
                    enterprisePaymentService.refundPayment({ userId, paymentId: created.id }),
                    enterprisePaymentService.refundPayment({ userId, paymentId: created.id })
                ]);
                const completed = results.filter((r) => r.status === 'completed' || r.already_refunded);
                assert.ok(completed.length >= 1);
                assert.strictEqual(
                    db.prepare("SELECT COUNT(*) AS c FROM refunds WHERE transaction_id = ? AND status = 'completed'").get(created.id).c,
                    1
                );
                const refundId = results.find((r) => r.refund_id).refund_id;
                assert.strictEqual(countWalletRefunds(userId, refundId), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Wallet credit happens exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 45, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                const result = await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                assert.strictEqual(walletBalance(userId), 45);
                assert.strictEqual(countWalletRefunds(userId, result.refund_id), 1);
                await enterprisePaymentService.refundPayment({ userId, paymentId: created.id });
                assert.strictEqual(walletBalance(userId), 45);
                assert.strictEqual(countWalletRefunds(userId, result.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    // ── D — Amount integrity ──
    console.log('\n--- Section D — Refund amount integrity ---');

    await test('TEST 16: Refund amount cannot exceed refundable amount', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 50, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await withProviderMocks(async () => {
                await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id,
                    amount: 30
                });
                await assert.rejects(
                    () => enterprisePaymentService.refundPayment({
                        userId,
                        paymentId: created.id,
                        amount: 25
                    }),
                    /refundable amount/i
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Negative/invalid refund amount rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 10, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);

            await assert.rejects(
                () => enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id,
                    amount: -5
                }),
                /positive/i
            );
            await assert.rejects(
                () => enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id,
                    amount: 0
                }),
                /positive/i
            );
        } finally {
            cleanupUser(userId);
        }
    });

    // ── E — D2 Step 3 compatibility ──
    console.log('\n--- Section E — D2 Step 3 semantics ---');

    await test('TEST 18: Refunded transaction still cannot be re-verified (Step 3 TEST 17)', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 10, currency: 'USD', provider: 'stripe'
            });
            db.prepare(`UPDATE payment_transactions SET status = 'refunded' WHERE id = ?`).run(created.id);
            await withProviderMocks(async () => {
                await assert.rejects(
                    () => enterprisePaymentService.verifyPayment(userId, created.transaction_id),
                    /cannot be verified/i
                );
                assert.strictEqual(loadTxnById(created.id).status, 'refunded');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n' + '='.repeat(50));
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(failed === 0 ? 'Result: ALL PASSED' : 'Result: FAILURES');
    process.exit(failed > 0 ? 1 : 0);
}

run();
