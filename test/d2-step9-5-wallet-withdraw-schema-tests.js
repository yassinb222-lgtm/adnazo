/**
 * D2 Step 9.5 — Wallet withdraw schema drift hardening tests
 *
 * Run: node test/d2-step9-5-wallet-withdraw-schema-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step95_wallet_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const enterprisePaymentService = require('../enterprise-payment-service');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerRefundMock = { status: 'succeeded', refundId: 're_d2s95_mock' };

function nextUserId() {
    userSeq += 1;
    return 896000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S95 ${RUN_ID}`, `d2s95_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s95_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function setWalletBalance(userId, balance) {
    enterprisePaymentService.getWallet(userId);
    db.prepare('UPDATE wallets SET balance = ? WHERE user_id = ?').run(balance, userId);
}

function walletBalance(userId) {
    const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return row ? Number(row.balance) : 0;
}

function countWithdrawTransactions(userId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM wallet_transactions
         WHERE user_id = ? AND transaction_type = 'withdraw'`
    ).get(userId).c;
}

function latestWithdrawTransaction(userId) {
    return db.prepare(
        `SELECT * FROM wallet_transactions
         WHERE user_id = ? AND transaction_type = 'withdraw'
         ORDER BY id DESC LIMIT 1`
    ).get(userId);
}

function buildWalletApp() {
    const app = express();
    app.use(express.json());
    delete require.cache[require.resolve('../src/modules/payment/wallet-routes')];
    app.use('/api', require('../src/modules/payment/wallet-routes'));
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
            req.on('error', (err) => { server.close(); reject(err); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function withProviderMocks(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => providerVerifyMock,
            refundPayment: async () => providerRefundMock
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerVerifyMock = { status: 'succeeded' };
        providerRefundMock = { status: 'succeeded', refundId: 're_d2s95_mock' };
    });
}

async function completeEnterprisePayment(userId, created) {
    await withProviderMocks(async () => {
        await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
    });
}

async function run() {
    console.log('\n=== D2 Step 9.5 — Wallet Withdraw Schema Tests ===\n');
    const app = buildWalletApp();
    const walletRoutesSrc = fs.readFileSync(
        path.join(__dirname, '../src/modules/payment/wallet-routes.js'),
        'utf8'
    );

    console.log('--- Section A — Withdrawal lifecycle ---');

    await test('TEST 1: Authenticated user can create a valid withdrawal request', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 100);
        try {
            const before = walletBalance(userId);
            const res = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 25 });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.json.success, true);
            assert.strictEqual(walletBalance(userId), before - 25);
            const txn = latestWithdrawTransaction(userId);
            assert.ok(txn);
            assert.strictEqual(txn.transaction_type, 'withdraw');
            assert.strictEqual(Number(txn.amount), 25);
            assert.strictEqual(txn.status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 2: Unauthenticated withdrawal is rejected', async () => {
        const res = await requestApp(app, 'POST', '/api/wallet/withdraw', {}, { amount: 10 });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 3: Client cannot withdraw from another user\'s wallet', async () => {
        const ownerId = nextUserId();
        const attackerId = nextUserId();
        createUser(ownerId);
        createUser(attackerId);
        setWalletBalance(ownerId, 200);
        setWalletBalance(attackerId, 0);
        try {
            const res = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(attackerId)}`
            }, { amount: 50, user_id: ownerId, userId: ownerId, account_id: ownerId });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(walletBalance(ownerId), 200);
            assert.strictEqual(walletBalance(attackerId), 0);
            assert.strictEqual(countWithdrawTransactions(attackerId), 0);
        } finally {
            cleanupUser(ownerId);
            cleanupUser(attackerId);
        }
    });

    await test('TEST 4: SQL uses the canonical transaction_type column', () => {
        assert.match(walletRoutesSrc, /transaction_type/);
        assert.doesNotMatch(walletRoutesSrc, /INSERT INTO wallet_transactions[\s\S]*?\btype\b[\s\S]*?description/);
    });

    await test('TEST 5: No reference to nonexistent type column in withdrawal path', () => {
        const withdrawBlock = walletRoutesSrc.slice(
            walletRoutesSrc.indexOf('router.post("/wallet/withdraw"'),
            walletRoutesSrc.indexOf('router.post("/wallet/transfer"')
        );
        assert.doesNotMatch(withdrawBlock, /,\s*type,/);
        assert.doesNotMatch(withdrawBlock, /description/);
    });

    await test('TEST 6: Withdrawal transaction is inserted with the correct transaction_type', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 80);
        try {
            await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 30 });
            const txn = latestWithdrawTransaction(userId);
            assert.strictEqual(txn.transaction_type, 'withdraw');
            assert.strictEqual(txn.user_id, userId);
            assert.ok(txn.reference.startsWith('WDR-'));
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Withdrawal does not create a negative wallet balance', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 40);
        try {
            await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 40 });
            assert.ok(walletBalance(userId) >= 0);
            assert.strictEqual(walletBalance(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Withdrawal exceeding available balance is rejected', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 20);
        try {
            const res = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 21 });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(walletBalance(userId), 20);
            assert.strictEqual(countWithdrawTransactions(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Exact-balance withdrawal behaves correctly', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 75.5);
        try {
            const res = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 75.5 });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(walletBalance(userId), 0);
            const txn = latestWithdrawTransaction(userId);
            assert.strictEqual(Number(txn.balance_after), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section B — Idempotency & concurrency ---');

    await test('TEST 10: Repeated withdrawal cannot double-deduct the same balance', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 100);
        try {
            const first = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 100 });
            const second = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 100 });
            assert.strictEqual(first.status, 200);
            assert.strictEqual(second.status, 400);
            assert.strictEqual(walletBalance(userId), 0);
            assert.strictEqual(countWithdrawTransactions(userId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 11: Concurrent withdrawal attempts cannot overspend the wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 100);
        try {
            const headers = { Authorization: `Bearer ${tokenFor(userId)}` };
            const results = await Promise.all([
                requestApp(app, 'POST', '/api/wallet/withdraw', headers, { amount: 60 }),
                requestApp(app, 'POST', '/api/wallet/withdraw', headers, { amount: 60 })
            ]);
            const successes = results.filter((r) => r.status === 200).length;
            const failures = results.filter((r) => r.status === 400).length;
            assert.strictEqual(successes, 1);
            assert.strictEqual(failures, 1);
            assert.ok(walletBalance(userId) >= 0);
            assert.strictEqual(walletBalance(userId), 40);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Failed/invalid withdrawal does not corrupt wallet balance', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 55);
        try {
            const invalid = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: -5 });
            const overspend = await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 999 });
            assert.strictEqual(invalid.status, 400);
            assert.strictEqual(overspend.status, 400);
            assert.strictEqual(walletBalance(userId), 55);
            assert.strictEqual(countWithdrawTransactions(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Withdrawal is recorded as completed (immediate route semantics)', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 30);
        try {
            await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 10 });
            const txn = latestWithdrawTransaction(userId);
            assert.strictEqual(txn.status, 'completed');
            assert.notStrictEqual(txn.status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section C — Regression guards ---');

    await test('TEST 14: Existing deposit flow remains intact', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                const deposit = enterprisePaymentService.depositFunds(userId, 50, 'USD', '', 'stripe', {});
                assert.strictEqual(deposit.status, 'pending');
                const pending = db.prepare(
                    `SELECT * FROM wallet_transactions WHERE user_id = ? AND transaction_type = 'deposit' AND status = 'pending'`
                ).get(userId);
                assert.ok(pending);
                const confirmed = await enterprisePaymentService.confirmDeposit(userId, deposit.payment_transaction_id);
                assert.strictEqual(confirmed.credited, true);
                assert.strictEqual(walletBalance(userId), 50);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: D2 Step 9.1 refund wallet credit remains intact', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId,
                amount: 40,
                currency: 'USD',
                provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            const before = walletBalance(userId);
            await withProviderMocks(async () => {
                const result = await enterprisePaymentService.refundPayment({
                    userId,
                    transactionId: created.transaction_id,
                    amount: 40,
                    reason: 'd2s95 refund regression'
                });
                assert.strictEqual(result.status, 'completed');
            });
            assert.ok(walletBalance(userId) > before);
            const refundTxn = db.prepare(
                `SELECT COUNT(*) AS c FROM wallet_transactions
                 WHERE user_id = ? AND transaction_type = 'refund' AND status = 'completed'`
            ).get(userId).c;
            assert.ok(refundTxn >= 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: D2 Step 9.2 webhook behavior remains intact', () => {
        const pfSrc = fs.readFileSync(path.join(__dirname, '../payment-financial-platform.js'), 'utf8');
        assert.match(pfSrc, /pfWebhookRouter/);
        assert.match(pfSrc, /verifyPfWebhookPayload/);
        assert.match(pfSrc, /claimPfWebhookEvent/);
    });

    await test('TEST 17: D2 Step 9.3 payment-job behavior remains intact', () => {
        const jobSrc = fs.readFileSync(path.join(__dirname, '../infrastructure/jobs/payment-job.js'), 'utf8');
        assert.match(jobSrc, /assertNoJobCompletionInjection/);
        assert.match(jobSrc, /enterprisePaymentService\.refundPayment/);
    });

    await test('TEST 18: D2 Step 9.4 expiration behavior remains intact', () => {
        const engineSrc = fs.readFileSync(path.join(__dirname, '../subscription-expiration-engine.js'), 'utf8');
        assert.match(engineSrc, /registerSubscriptionExpirationJob/);
        assert.match(engineSrc, /WHERE id = \? AND status = 'active'/);
        const serverSrc = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
        assert.match(serverSrc, /registerSubscriptionExpirationJob\s*\(\s*cron\s*\)/);
    });

    await test('TEST 19: Direct SQLite assertions confirm wallet balance before/after', async () => {
        const userId = nextUserId();
        createUser(userId);
        setWalletBalance(userId, 120);
        try {
            const beforeRow = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
            assert.strictEqual(Number(beforeRow.balance), 120);
            await requestApp(app, 'POST', '/api/wallet/withdraw', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 45 });
            const afterRow = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
            assert.strictEqual(Number(afterRow.balance), 75);
            const txn = db.prepare(
                `SELECT transaction_type, amount, balance_after, status, user_id
                 FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 1`
            ).get(userId);
            assert.strictEqual(txn.transaction_type, 'withdraw');
            assert.strictEqual(Number(txn.amount), 45);
            assert.strictEqual(Number(txn.balance_after), 75);
            assert.strictEqual(txn.status, 'completed');
            assert.strictEqual(txn.user_id, userId);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Static audit confirms no unsafe type column in withdrawal implementation', () => {
        const withdrawBlock = walletRoutesSrc.slice(
            walletRoutesSrc.indexOf('router.post("/wallet/withdraw"'),
            walletRoutesSrc.indexOf('router.post("/wallet/transfer"')
        );
        assert.doesNotMatch(withdrawBlock, /,\s*type,/);
        assert.doesNotMatch(withdrawBlock, /description/);
        assert.match(withdrawBlock, /transaction_type/);
        assert.match(withdrawBlock, /secureWithdraw/);
        assert.match(withdrawBlock, /db\.transaction/);
    });

    console.log('\n=== D2 Step 9.5 Test Summary ===');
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
