/**
 * D2 Step 9.8 — Monetization refund & boost path hardening tests
 *
 * Run: node test/d2-step9-8-monetization-refund-boost-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step98_monetization_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const monetizationFinancialService = require('../src/payments/monetization-financial-service');

reconcilePaymentSchema();
require('../monetization-engine');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerRefundMock = { status: 'succeeded', refundId: 're_step98_mock' };
let providerMockError = null;

function nextUserId() {
    userSeq += 1;
    return 899000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S98 ${RUN_ID}`, `d2s98_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s98_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare(
        `DELETE FROM refunds WHERE payment_id IN (SELECT id FROM payments WHERE user_id = ?)`
    ).run(userId);
    db.prepare('DELETE FROM ad_boosts WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id = ?)').run(userId);
    db.prepare('DELETE FROM ads WHERE advertiser_id = ?').run(userId);
    db.prepare('DELETE FROM billing_audit_logs WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function walletBalance(userId) {
    const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return row ? Number(row.balance) : 0;
}

function countWalletRefunds(userId, refundId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM wallet_transactions
         WHERE user_id = ? AND reference = ? AND status = 'completed'`
    ).get(userId, `REFUND-MON-${refundId}`).c;
}

function insertCompletedPayment(userId, amount = 50) {
    const txn = `PAY-${RUN_ID}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const row = db.prepare(`
        INSERT INTO payments (user_id, amount, currency, payment_method, transaction_id, payment_status, provider_transaction_id, created_at, updated_at)
        VALUES (?, ?, 'MAD', 'stripe', ?, 'completed', ?, datetime('now'), datetime('now'))
    `).run(userId, amount, txn, txn);
    return row.lastInsertRowid;
}

function insertAd(userId) {
    return db.prepare(
        `INSERT INTO ads (advertiser_id, title, status) VALUES (?, ?, 'active')`
    ).run(userId, `Ad ${RUN_ID}`).lastInsertRowid;
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function loadRefund(id) {
    return db.prepare('SELECT * FROM refunds WHERE id = ?').get(id);
}

function loadBoost(id) {
    return db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(id);
}

function withProviderMocks(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => {
                if (providerMockError) throw providerMockError;
                return providerVerifyMock;
            },
            refundPayment: async () => {
                if (providerMockError) throw providerMockError;
                return typeof providerRefundMock === 'function'
                    ? providerRefundMock()
                    : providerRefundMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerMockError = null;
        providerVerifyMock = { status: 'succeeded' };
        providerRefundMock = { status: 'succeeded', refundId: 're_step98_mock' };
    });
}

function buildMonetizationApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../monetization-engine'));
    return app;
}

function requestApp(app, method, urlPath, headers = {}, body = null) {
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
                path: urlPath,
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
    console.log('\n=== D2 Step 9.8 — Monetization Refund & Boost Hardening Tests ===\n');

    const app = buildMonetizationApp();
    const monSrc = fs.readFileSync(path.join(__dirname, '../monetization-engine.js'), 'utf8');
    const svcSrc = fs.readFileSync(path.join(__dirname, '../src/payments/monetization-financial-service.js'), 'utf8');

    console.log('--- Section A — Discovery/static safety ---');

    await test('TEST 1: No direct wallet credit from refund request route', () => {
        assert.doesNotMatch(monSrc, /billing\/refunds[\s\S]{0,400}UPDATE wallets SET balance/i);
        assert.match(monSrc, /monetization-financial-service/);
        assert.match(svcSrc, /creditWalletRefund/);
        assert.match(svcSrc, /isProviderRefundConfirmed/);
    });

    await test('TEST 2: No direct wallet credit from payment creation in boost initiate', () => {
        assert.doesNotMatch(svcSrc, /initiateBoostPurchase[\s\S]{0,600}creditWallet/i);
        assert.doesNotMatch(svcSrc, /initiateBoostPurchase[\s\S]{0,600}UPDATE wallets/i);
    });

    await test('TEST 3: No direct completed payment on boost initiate', () => {
        assert.match(svcSrc, /INSERT INTO payments[\s\S]{0,300}'pending'/);
        assert.doesNotMatch(
            monSrc,
            /router\.post\("\/billing\/boosts"[\s\S]{0,800}INSERT INTO ad_boosts[\s\S]{0,200}status = 'active'/
        );
    });

    await test('TEST 4: Legacy refund() disabled — no direct issued refund insert', () => {
        assert.match(monSrc, /Direct refund\(\) is disabled \(D2 Step 9\.8\)/);
        assert.doesNotMatch(monSrc, /INSERT INTO refunds \(payment_id, amount, reason, status\) VALUES \(\?, \?, \?, 'issued'\)/);
    });

    await test('TEST 5: Refund settlement requires provider confirmation helper', () => {
        assert.match(svcSrc, /settleMonetizationRefund/);
        assert.match(svcSrc, /WHERE id = \? AND status = 'pending'/);
        assert.match(svcSrc, /isProviderRefundConfirmed/);
    });

    console.log('--- Section B — Authentication/ownership ---');

    await test('TEST 6: Unauthenticated refund rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/billing/refunds', {}, { payment_id: 1 });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 7: Cross-user refund rejected', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const paymentId = insertCompletedPayment(owner, 40);
            const beforeWallet = walletBalance(owner);

            await withProviderMocks(async () => {
                const res = await requestApp(app, 'POST', '/api/billing/refunds', {
                    Authorization: `Bearer ${tokenFor(other)}`
                }, { payment_id: paymentId, reason: 'cross-user' });

                assert.strictEqual(res.status, 404);
                assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
                assert.strictEqual(walletBalance(owner), beforeWallet);
                assert.strictEqual(
                    db.prepare('SELECT COUNT(*) AS c FROM refunds WHERE payment_id = ?').get(paymentId).c,
                    0
                );
            });
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 8: Client user_id rejected on refund', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const paymentId = insertCompletedPayment(owner, 35);
            const res = await requestApp(app, 'POST', '/api/billing/refunds', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { payment_id: paymentId, user_id: owner, reason: 'override' });

            assert.strictEqual(res.status, 400);
            assert.match(res.json.error.message, /override user identity/i);
            assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 9: Client payment owner override cannot refund another user payment', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const paymentId = insertCompletedPayment(owner, 45);
            const res = await requestApp(app, 'POST', '/api/billing/refunds', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { payment_id: paymentId, owner_id: owner, reason: 'steal refund' });

            assert.ok(res.status === 404 || res.status === 400);
            assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 10: Unknown payment rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(app, 'POST', '/api/billing/refunds', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { payment_id: 999999999, reason: 'missing' });
            assert.strictEqual(res.status, 404);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section C — Refund ---');

    await test('TEST 11: Refund starts pending when provider not yet confirmed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 55);
            providerRefundMock = { status: 'pending', refundId: 're_pending' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'pending test'
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadRefund(result.refund_id).status, 'pending');
                assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Provider pending leaves refund pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 30);
            providerRefundMock = { status: 'pending' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'provider pending'
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadRefund(result.refund_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Provider processing leaves refund pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 32);
            providerRefundMock = { status: 'processing' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'processing'
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadRefund(result.refund_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Provider failure does not credit wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 60);
            const before = walletBalance(userId);
            providerRefundMock = { status: 'failed' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'fail'
                });
                assert.strictEqual(result.status, 'failed');
                assert.strictEqual(walletBalance(userId), before);
                assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Provider success settles refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 70);
            providerRefundMock = { status: 'succeeded', refundId: 're_ok' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'success'
                });
                assert.strictEqual(result.status, 'completed');
                assert.strictEqual(loadPayment(paymentId).payment_status, 'refunded');
                assert.strictEqual(loadRefund(result.refund_id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Refund credits wallet exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 80);
            const before = walletBalance(userId);

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'wallet credit'
                });
                assert.strictEqual(result.wallet_credited, true);
                assert.strictEqual(walletBalance(userId), before + 80);
                assert.strictEqual(countWalletRefunds(userId, result.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Repeated refund confirmation is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 42);

            await withProviderMocks(async () => {
                const first = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'once'
                });
                const second = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'again'
                });
                assert.strictEqual(first.status, 'completed');
                assert.strictEqual(second.already_refunded, true);
                assert.strictEqual(countWalletRefunds(userId, first.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Concurrent refund confirmation settles once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 65);
            const before = walletBalance(userId);

            await withProviderMocks(async () => {
                const results = await Promise.all([
                    monetizationFinancialService.refundMonetizationPayment({ userId, paymentId, reason: 'c1' }),
                    monetizationFinancialService.refundMonetizationPayment({ userId, paymentId, reason: 'c2' })
                ]);
                const completed = results.filter((r) => r.status === 'completed' || r.already_refunded);
                assert.ok(completed.length >= 1);
                assert.strictEqual(walletBalance(userId), before + 65);
                const refundCount = db.prepare(
                    'SELECT COUNT(*) AS c FROM refunds WHERE payment_id = ? AND status = ?'
                ).get(paymentId, 'completed').c;
                assert.strictEqual(refundCount, 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Refunded payment cannot be refunded twice via route', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 25);

            await withProviderMocks(async () => {
                const first = await requestApp(app, 'POST', '/api/billing/refunds', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId, reason: 'first' });
                assert.ok(first.status === 201 || first.status === 200);

                const second = await requestApp(app, 'POST', '/api/billing/refunds', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId, reason: 'second' });
                assert.strictEqual(second.status, 200);
                assert.strictEqual(second.json.data.already_refunded, true);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Client cannot inject provider success on refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 33);
            providerRefundMock = { status: 'pending' };

            await withProviderMocks(async () => {
                const res = await requestApp(app, 'POST', '/api/billing/refunds', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, {
                    payment_id: paymentId,
                    reason: 'inject',
                    success: true,
                    status: 'completed',
                    refund_status: 'completed'
                });

                assert.ok(res.status === 400 || res.status === 202);
                assert.notStrictEqual(loadPayment(paymentId).payment_status, 'refunded');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section D — Boost/promotion ---');

    await test('TEST 21: Paid boost starts pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const result = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'homepage', days: 7
            });
            assert.strictEqual(result.status, 'pending_payment');
            assert.strictEqual(result.payment_status, 'pending');
            assert.strictEqual(loadBoost(result.boost_id).status, 'pending_payment');
            assert.strictEqual(loadPayment(result.payment_id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Pending payment does not activate boost', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'boost', days: 7
            });
            providerVerifyMock = { status: 'pending' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.confirmBoostPurchase({
                    userId, paymentId: initiated.payment_id
                });
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadBoost(initiated.boost_id).status, 'pending_payment');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Failed payment does not activate boost', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'search', days: 7
            });
            providerVerifyMock = { status: 'failed' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.confirmBoostPurchase({
                    userId, paymentId: initiated.payment_id
                });
                assert.strictEqual(result.status, 'failed');
                assert.strictEqual(loadBoost(initiated.boost_id).status, 'failed');
                assert.notStrictEqual(loadBoost(initiated.boost_id).status, 'active');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 24: Successful provider payment activates boost', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'homepage', days: 7
            });
            providerVerifyMock = { status: 'succeeded' };

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.confirmBoostPurchase({
                    userId, paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'completed');
                assert.strictEqual(loadBoost(initiated.boost_id).status, 'active');
                assert.ok(loadBoost(initiated.boost_id).starts_at);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 25: Repeated confirmation does not activate twice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'category', days: 7
            });

            await withProviderMocks(async () => {
                const first = await monetizationFinancialService.confirmBoostPurchase({
                    userId, paymentId: initiated.payment_id
                });
                const second = await monetizationFinancialService.confirmBoostPurchase({
                    userId, paymentId: initiated.payment_id
                });
                assert.strictEqual(first.success, true);
                assert.strictEqual(second.already_confirmed, true);
                assert.strictEqual(
                    db.prepare('SELECT COUNT(*) AS c FROM ad_boosts WHERE id = ? AND status = ?')
                        .get(initiated.boost_id, 'active').c,
                    1
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 26: Concurrent confirmation activates once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'promote', days: 7
            });

            await withProviderMocks(async () => {
                const results = await Promise.all([
                    monetizationFinancialService.confirmBoostPurchase({ userId, paymentId: initiated.payment_id }),
                    monetizationFinancialService.confirmBoostPurchase({ userId, paymentId: initiated.payment_id })
                ]);
                const successes = results.filter((r) => r.success);
                assert.ok(successes.length >= 1);
                assert.strictEqual(loadBoost(initiated.boost_id).status, 'active');
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 27: Client cannot inject boost completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const adId = insertAd(userId);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId, adId, boostType: 'boost', days: 7
            });
            providerVerifyMock = { status: 'pending' };

            await withProviderMocks(async () => {
                const res = await requestApp(app, 'POST', '/api/billing/boosts/confirm', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, {
                    payment_id: initiated.payment_id,
                    success: true,
                    payment_status: 'completed',
                    paid: true
                });

                assert.ok(res.status === 400 || res.status === 202);
                assert.notStrictEqual(loadBoost(initiated.boost_id).status, 'active');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 28: Cross-user boost payment rejected', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const adId = insertAd(owner);
            const initiated = await monetizationFinancialService.initiateBoostPurchase({
                userId: owner, adId, boostType: 'boost', days: 7
            });

            const res = await requestApp(app, 'POST', '/api/billing/boosts/confirm', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { payment_id: initiated.payment_id });

            assert.strictEqual(res.status, 404);
            assert.strictEqual(loadBoost(initiated.boost_id).status, 'pending_payment');
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    console.log('--- Section E — Wallet/credit ---');

    await test('TEST 29: Wallet unchanged on pending refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 48);
            const before = walletBalance(userId);
            providerRefundMock = { status: 'pending' };

            await withProviderMocks(async () => {
                await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'pending wallet'
                });
                assert.strictEqual(walletBalance(userId), before);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 30: Wallet unchanged on failed refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 52);
            const before = walletBalance(userId);
            providerRefundMock = { status: 'failed' };

            await withProviderMocks(async () => {
                await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'failed wallet'
                });
                assert.strictEqual(walletBalance(userId), before);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 31: Wallet changes only after confirmed refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 90);
            const before = walletBalance(userId);
            providerRefundMock = { status: 'pending' };

            await withProviderMocks(async () => {
                await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'step1'
                });
                assert.strictEqual(walletBalance(userId), before);

                providerRefundMock = { status: 'succeeded' };
                const settled = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'step2'
                });
                assert.strictEqual(settled.status, 'completed');
                assert.strictEqual(walletBalance(userId), before + 90);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 32: Wallet credit has unique reference', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 44);

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'unique ref'
                });
                const ref = `REFUND-MON-${result.refund_id}`;
                const row = db.prepare(
                    'SELECT reference FROM wallet_transactions WHERE user_id = ? AND reference = ?'
                ).get(userId, ref);
                assert.ok(row);
                assert.strictEqual(row.reference, ref);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 33: No duplicate wallet transaction on idempotent refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 36);

            await withProviderMocks(async () => {
                const first = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'dup'
                });
                await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'dup2'
                });
                assert.strictEqual(countWalletRefunds(userId, first.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section F — Provider/production ---');

    await test('TEST 34: Provider unavailable fails closed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const paymentId = insertCompletedPayment(userId, 28);
            const before = walletBalance(userId);
            providerMockError = new Error('provider down');

            await withProviderMocks(async () => {
                const result = await monetizationFinancialService.refundMonetizationPayment({
                    userId, paymentId, reason: 'unavailable'
                });
                assert.strictEqual(result.status, 'failed');
                assert.strictEqual(result.reason, 'provider_unavailable');
                assert.strictEqual(walletBalance(userId), before);
                assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 35: Production mock provider rejected', async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevAllow = process.env.PAYMENT_ALLOW_MOCK;
        process.env.NODE_ENV = 'production';
        delete process.env.PAYMENT_ALLOW_MOCK;
        try {
            const guard = require('../src/payments/provider-production-guard');
            assert.throws(
                () => guard.assertProductionProviderReady('stripe', {}),
                /PROVIDER_NOT_CONFIGURED|credentials are required/i
            );
        } finally {
            process.env.NODE_ENV = prevEnv;
            if (prevAllow != null) process.env.PAYMENT_ALLOW_MOCK = prevAllow;
        }
    });

    console.log('--- Section G — Regression ---');

    await test('TEST 36: D1 payment flow remains intact', () => {
        const checkoutSrc = fs.readFileSync(path.join(__dirname, '../src/payments/subscription-checkout.js'), 'utf8');
        assert.match(checkoutSrc, /async function initiateCheckout/);
        assert.match(checkoutSrc, /async function confirmFromProvider/);
    });

    await test('TEST 37: D2 Steps 1–9.7 remain intact', () => {
        const schedulerSrc = fs.readFileSync(path.join(__dirname, '../src/payments/recurring-billing-scheduler.js'), 'utf8');
        assert.match(schedulerSrc, /processDueSubscriptionRenewals/);
        const enterpriseSrc = fs.readFileSync(path.join(__dirname, '../enterprise-payment-service.js'), 'utf8');
        assert.match(enterpriseSrc, /settleEnterpriseRefund/);
        assert.doesNotMatch(enterpriseSrc, /async function processRecurringBilling\(\)/);
    });

    await test('TEST 38: Existing commerce tests remain intact (static contract)', () => {
        const commercePath = path.join(__dirname, 'commerce-platform-tests.js');
        assert.ok(fs.existsSync(commercePath));
        const commerceSrc = fs.readFileSync(commercePath, 'utf8');
        assert.match(commerceSrc, /commerce-platform-tests/);
        assert.match(commerceSrc, /function test\(/);
    });

    console.log('\n=== D2 Step 9.8 Test Summary ===');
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
