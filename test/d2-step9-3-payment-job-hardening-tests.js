/**
 * D2 Step 9.3 — Payment job hardening tests
 *
 * Run: node test/d2-step9-3-payment-job-hardening-tests.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step93_job_secret';

const { db } = require('../db');
const paymentJob = require('../infrastructure/jobs/payment-job');
const enterprisePaymentService = require('../enterprise-payment-service');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerRefundMock = { status: 'succeeded', refundId: 're_job_mock' };
let providerMockError = null;

function nextUserId() {
    userSeq += 1;
    return 894000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `D2S93 ${RUN_ID}`, `d2s93_${RUN_ID}_${userId}@test.local`);
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function loadEnterpriseTxn(id) {
    return db.prepare('SELECT * FROM payment_transactions WHERE id = ?').get(id);
}

function walletBalance(userId) {
    const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return row ? Number(row.balance) : 0;
}

function countWalletRefunds(userId, refundId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM wallet_transactions
         WHERE user_id = ? AND reference = ? AND status = 'completed'`
    ).get(userId, `REFUND-${refundId}`)?.c || 0;
}

function withProviderMocks(fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async (params) => {
                if (providerMockError) throw providerMockError;
                return typeof providerVerifyMock === 'function'
                    ? providerVerifyMock(params)
                    : providerVerifyMock;
            },
            refundPayment: async (params) => {
                if (providerMockError) throw providerMockError;
                return typeof providerRefundMock === 'function'
                    ? providerRefundMock(params)
                    : providerRefundMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerMockError = null;
        providerVerifyMock = { status: 'succeeded' };
        providerRefundMock = { status: 'succeeded', refundId: 're_job_mock' };
    });
}

async function completeEnterprisePayment(userId, created) {
    await withProviderMocks(async () => {
        await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
    });
}

async function run() {
    console.log('\n=== D2 Step 9.3 — Payment Job Hardening Tests ===\n');

    console.log('--- Section A — Payload injection & initiation ---');

    await test('TEST 1: Job payload cannot inject completion status', async () => {
        await assert.rejects(
            () => paymentJob.process({ action: 'verify', paymentId: 1, status: 'completed' }),
            /cannot inject status/i
        );
        await assert.rejects(
            () => paymentJob.process({ action: 'verify', paymentId: 1, success: true }),
            /cannot force payment success/i
        );
    });

    await test('TEST 2: Process action is non-terminal (pending stays pending for enterprise)', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 20, currency: 'USD', provider: 'stripe'
            });
            const result = await paymentJob.process({
                action: 'process',
                transactionId: created.transaction_id
            });
            assert.strictEqual(result.non_terminal, true);
            assert.strictEqual(loadEnterpriseTxn(created.id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section B — Verify lifecycle ---');

    await test('TEST 3: Pending payment remains pending without provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 25, currency: 'USD', provider: 'stripe'
            });
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'pending' };
                const result = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id
                });
                assert.strictEqual(result.result.success, false);
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 4: Confirmed provider success completes exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 30, currency: 'USD', provider: 'stripe'
            });
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'succeeded' };
                await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id
                });
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'completed');
                const second = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id
                });
                assert.strictEqual(second.result.already_confirmed, true);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 5: Provider failure does not become completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 18, currency: 'USD', provider: 'stripe'
            });
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'failed' };
                const result = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id
                });
                assert.strictEqual(result.result.success, false);
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'failed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Unknown payment ID does not create settlement', async () => {
        const before = db.prepare("SELECT COUNT(*) AS c FROM payment_transactions WHERE status = 'completed'").get().c;
        await assert.rejects(
            () => paymentJob.process({ action: 'verify', paymentId: 999999992 }),
            /not found/i
        );
        const after = db.prepare("SELECT COUNT(*) AS c FROM payment_transactions WHERE status = 'completed'").get().c;
        assert.strictEqual(before, after);
    });

    await test('TEST 7: Verify uses DB ownership (job userId ignored if mismatched)', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        try {
            const created = enterprisePaymentService.createPayment({
                userId: owner, amount: 22, currency: 'USD', provider: 'stripe'
            });
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'succeeded' };
                const result = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id,
                    userId: other
                });
                assert.strictEqual(result.result.success, true);
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'completed');
            });
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    console.log('\n--- Section C — Refund lifecycle ---');

    await test('TEST 8: Refund job cannot complete without provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 40, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'pending', refundId: 're_pending_job' };
                const result = await paymentJob.process({
                    action: 'refund',
                    paymentId: created.id
                });
                assert.strictEqual(result.result.status, 'pending');
                assert.strictEqual(result.result.success, false);
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'completed');
                assert.strictEqual(walletBalance(userId), 0);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Confirmed refund settles exactly once via job', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 55, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'succeeded', refundId: 're_job_settle' };
                const result = await paymentJob.process({
                    action: 'refund',
                    paymentId: created.id
                });
                assert.strictEqual(result.result.status, 'completed');
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'refunded');
                assert.strictEqual(walletBalance(userId), 55);
                assert.ok(result.result.refund_id);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Wallet refund credit cannot occur twice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 33, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'succeeded', refundId: 're_job_idem' };
                const first = await paymentJob.process({
                    action: 'refund',
                    paymentId: created.id
                });
                const second = await paymentJob.process({
                    action: 'refund',
                    paymentId: created.id
                });
                assert.strictEqual(first.result.status, 'completed');
                assert.strictEqual(second.result.already_refunded, true);
                assert.strictEqual(walletBalance(userId), 33);
                assert.strictEqual(countWalletRefunds(userId, first.result.refund_id), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Concurrency ---');

    await test('TEST 11: Concurrent verify completes exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 28, currency: 'USD', provider: 'stripe'
            });
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'succeeded' };
                await Promise.all([
                    paymentJob.process({ action: 'verify', transactionId: created.transaction_id }),
                    paymentJob.process({ action: 'verify', transactionId: created.transaction_id })
                ]);
                assert.strictEqual(
                    db.prepare("SELECT COUNT(*) AS c FROM payment_transactions WHERE id = ? AND status = 'completed'").get(created.id).c,
                    1
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section E — Regression smoke ---');

    await test('TEST 12: D2 Step 9.1 refund service remains provider-gated', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({
                userId, amount: 12, currency: 'USD', provider: 'stripe'
            });
            await completeEnterprisePayment(userId, created);
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'pending', refundId: 're_smoke' };
                const direct = await enterprisePaymentService.refundPayment({
                    userId,
                    paymentId: created.id
                });
                assert.strictEqual(direct.status, 'pending');
                assert.strictEqual(loadEnterpriseTxn(created.id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: D2 Step 9.2 PF webhook legacy endpoint still blocked', async () => {
        const src = fs.readFileSync(path.join(__dirname, '../payment-financial-platform.js'), 'utf8');
        assert.ok(src.includes('WEBHOOK_VERIFICATION_REQUIRED'));
        assert.ok(src.includes('pfWebhookRouter'));
        assert.ok(src.includes('settlePfPaymentSucceeded'));
        assert.ok(src.includes('Legacy webhook endpoint — unsigned settlement disabled'));
    });

    await test('TEST 14: Static audit — no direct terminal payment_status mutation in payment-job', () => {
        const src = fs.readFileSync(path.join(__dirname, '../infrastructure/jobs/payment-job.js'), 'utf8');
        assert.ok(!src.includes("payment_status = 'completed'"));
        assert.ok(!src.includes("payment_status = 'refunded'"));
        assert.ok(!src.includes("SET status = 'refunded'"));
        assert.ok(src.includes('paymentService.verifyPayment'));
        assert.ok(src.includes('enterprisePaymentService.refundPayment'));
        assert.ok(src.includes('assertNoJobCompletionInjection'));
    });

    await test('TEST 15: Canonical process action only marks processing from pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        const sub = db.prepare(
            `INSERT INTO subscriptions (user_id, plan_id, status) VALUES (?, 1, 'incomplete')`
        ).run(userId);
        const pay = db.prepare(
            `INSERT INTO payments (user_id, subscription_id, amount, payment_method, payment_status, transaction_id)
             VALUES (?, ?, 10, 'stripe', 'pending', ?)`
        ).run(userId, sub.lastInsertRowid, `TXN-${RUN_ID}-canon`);
        try {
            const result = await paymentJob.process({
                action: 'process',
                paymentId: pay.lastInsertRowid
            });
            assert.strictEqual(result.status, 'processing');
            assert.strictEqual(
                db.prepare('SELECT payment_status FROM payments WHERE id = ?').get(pay.lastInsertRowid).payment_status,
                'processing'
            );
        } finally {
            db.prepare('DELETE FROM payments WHERE id = ?').run(pay.lastInsertRowid);
            db.prepare('DELETE FROM subscriptions WHERE id = ?').run(sub.lastInsertRowid);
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
