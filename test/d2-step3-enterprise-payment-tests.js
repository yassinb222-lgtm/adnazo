/**
 * D2 Step 3 — Enterprise payment bypass hardening tests
 *
 * Run: node test/d2-step3-enterprise-payment-tests.js
 */

const assert = require('assert');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step3_test_secret';

const { db } = require('../db');
const enterprisePaymentService = require('../enterprise-payment-service');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerMock = null;
let providerMockError = null;

function nextUserId() {
    userSeq += 1;
    return 892000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S3 ${RUN_ID}`, `d2s3_${RUN_ID}_${userId}@test.local`);
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM payment_fraud_flags WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM enterprise_invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function loadTxn(transactionId) {
    return db.prepare('SELECT * FROM payment_transactions WHERE transaction_id = ?').get(transactionId);
}

function loadTxnById(id) {
    return db.prepare('SELECT * FROM payment_transactions WHERE id = ?').get(id);
}

function withProviderMock(mockResult, fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    providerMock = mockResult;
    providerMockError = null;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async (params) => {
                if (providerMockError) throw providerMockError;
                if (typeof providerMock === 'function') return providerMock(params);
                return providerMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerMock = null;
        providerMockError = null;
    });
}

function withProviderMockError(err, fn) {
    const paymentProvider = require('../src/payments/payment-provider');
    const original = paymentProvider.createPaymentProvider;
    paymentProvider.createPaymentProvider = (name, config) => {
        const instance = original(name, config);
        return {
            ...instance,
            verifyPayment: async () => {
                throw err;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
    });
}

async function runSuite() {
    console.log('=== D2 Step 3 — Enterprise Payment Tests ===\n');

    // ── A — Creation ──
    console.log('--- Section A — Creation ---');

    await test('TEST 1: Enterprise payment creation starts pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const result = enterprisePaymentService.createPayment({
                userId,
                amount: 25,
                currency: 'USD',
                provider: 'stripe'
            });
            assert.strictEqual(result.status, 'pending');
            assert.strictEqual(loadTxn(result.transaction_id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 2: Client cannot create completed transaction via status', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => enterprisePaymentService.createPayment({
                    userId,
                    amount: 25,
                    currency: 'USD',
                    provider: 'stripe',
                    status: 'completed'
                }),
                /cannot set status/i
            );
            assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM payment_transactions WHERE user_id = ?').get(userId).c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 3: Client cannot inject payment_status=completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => enterprisePaymentService.createPayment({
                    userId,
                    amount: 25,
                    currency: 'USD',
                    provider: 'stripe',
                    payment_status: 'completed'
                }),
                /cannot set payment_status/i
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 4: Client cannot inject success/completed flags', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => enterprisePaymentService.createPayment({
                    userId,
                    amount: 25,
                    currency: 'USD',
                    provider: 'stripe',
                    success: true
                }),
                /cannot force payment success/i
            );
            assert.throws(
                () => enterprisePaymentService.createPayment({
                    userId,
                    amount: 25,
                    currency: 'USD',
                    provider: 'stripe',
                    metadata: { completed: true }
                }),
                /metadata.completed/i
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 5: Authoritative server amount preserved at creation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const result = enterprisePaymentService.createPayment({
                userId,
                amount: 42.5,
                currency: 'MAD',
                provider: 'stripe',
                metadata: { amount: 0.01, status: 'pending' }
            });
            const row = loadTxn(result.transaction_id);
            assert.strictEqual(Number(row.amount), 42.5);
            assert.strictEqual(row.currency, 'MAD');
        } finally {
            cleanupUser(userId);
        }
    });

    // ── B — Verification ──
    console.log('\n--- Section B — Verification ---');

    await test('TEST 6: Provider succeeded completes transaction', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'succeeded' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Provider completed completes transaction', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'completed' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Provider pending leaves transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'pending' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Provider processing leaves transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'processing' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Provider requires_action leaves transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'requires_action' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 11: Provider failed marks failed, never completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'failed' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'failed');
                assert.notStrictEqual(loadTxn(created.transaction_id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Provider unavailable leaves transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMockError(new Error('Provider unavailable'), async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(result.status, 'pending');
                assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Unknown transaction does not create completed row', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const before = db.prepare('SELECT COUNT(*) AS c FROM payment_transactions WHERE user_id = ?').get(userId).c;
            await assert.rejects(
                () => enterprisePaymentService.verifyPayment(userId, `UNKNOWN_${RUN_ID}`),
                /not found/i
            );
            const after = db.prepare('SELECT COUNT(*) AS c FROM payment_transactions WHERE user_id = ?').get(userId).c;
            assert.strictEqual(after, before);
            assert.strictEqual(
                db.prepare("SELECT COUNT(*) AS c FROM payment_transactions WHERE status = 'completed' AND user_id = ?").get(userId).c,
                0
            );
        } finally {
            cleanupUser(userId);
        }
    });

    // ── C — Security ──
    console.log('\n--- Section C — Security ---');

    await test('TEST 14: User A cannot verify User B transaction', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const created = enterprisePaymentService.createPayment({ userId: userB, amount: 10, currency: 'USD', provider: 'stripe' });
            await assert.rejects(
                () => enterprisePaymentService.verifyPayment(userA, created.transaction_id),
                /not found/i
            );
            assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 15: Failed transaction cannot be promoted to completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            db.prepare(`UPDATE payment_transactions SET status = 'failed' WHERE id = ?`).run(created.id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                const result = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'failed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Cancelled transaction cannot be promoted', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            db.prepare(`UPDATE payment_transactions SET status = 'cancelled' WHERE id = ?`).run(created.id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await assert.rejects(
                    () => enterprisePaymentService.verifyPayment(userId, created.transaction_id),
                    /cannot be verified/i
                );
                assert.strictEqual(loadTxn(created.transaction_id).status, 'cancelled');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Refunded transaction cannot be promoted', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            db.prepare(`UPDATE payment_transactions SET status = 'refunded' WHERE id = ?`).run(created.id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await assert.rejects(
                    () => enterprisePaymentService.verifyPayment(userId, created.transaction_id),
                    /cannot be verified/i
                );
                assert.strictEqual(loadTxn(created.transaction_id).status, 'refunded');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    // ── D — Idempotency ──
    console.log('\n--- Section D — Idempotency ---');

    await test('TEST 18: Re-verifying completed transaction is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'succeeded' }, async () => {
                await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                const second = await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                assert.strictEqual(second.already_confirmed, true);
                assert.strictEqual(second.success, true);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Repeated successful verification does not duplicate completion', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'succeeded' }, async () => {
                await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                await enterprisePaymentService.verifyPayment(userId, created.transaction_id);
                const count = db.prepare(
                    "SELECT COUNT(*) AS c FROM payment_transactions WHERE user_id = ? AND status = 'completed'"
                ).get(userId).c;
                assert.strictEqual(count, 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Concurrent verification completes exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 10, currency: 'USD', provider: 'stripe' });
            await withProviderMock({ status: 'succeeded' }, async () => {
                const [a, b] = await Promise.all([
                    enterprisePaymentService.verifyPayment(userId, created.transaction_id),
                    enterprisePaymentService.verifyPayment(userId, created.transaction_id)
                ]);
                const successes = [a, b].filter((r) => r.success === true).length;
                assert.ok(successes >= 1);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'completed');
                assert.strictEqual(
                    db.prepare("SELECT COUNT(*) AS c FROM payment_transactions WHERE id = ? AND status = 'completed'").get(created.id).c,
                    1
                );
            });
        } finally {
            cleanupUser(userId);
        }
    });

    // ── E — Job compatibility ──
    console.log('\n--- Section E — Job Compatibility ---');

    await test('TEST 21: payment-job enterprise verify uses hardened path', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 15, currency: 'USD', provider: 'stripe' });
            const paymentJob = require('../infrastructure/jobs/payment-job');
            await withProviderMock({ status: 'succeeded' }, async () => {
                const jobResult = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id,
                    userId
                });
                assert.strictEqual(jobResult.enterprise, true);
                assert.strictEqual(jobResult.result.success, true);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'completed');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: payment-job cannot complete without provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = enterprisePaymentService.createPayment({ userId, amount: 15, currency: 'USD', provider: 'stripe' });
            const paymentJob = require('../infrastructure/jobs/payment-job');
            await withProviderMock({ status: 'pending' }, async () => {
                const jobResult = await paymentJob.process({
                    action: 'verify',
                    transactionId: created.transaction_id,
                    userId
                });
                assert.strictEqual(jobResult.result.success, false);
                assert.strictEqual(loadTxn(created.transaction_id).status, 'pending');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n=== D2 Step 3 Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
    process.exit(failed === 0 ? 0 : 1);
}

runSuite().catch((err) => {
    console.error(err);
    process.exit(1);
});
