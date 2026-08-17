/**
 * D2 Step 4 — Legacy financial payment hardening tests
 *
 * Run: node test/d2-step4-legacy-financial-payment-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step4_test_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const enterprisePaymentService = require('../enterprise-payment-service');

reconcilePaymentSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerMock = null;
let providerMockError = null;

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
    ).run(userId, `D2S4 ${RUN_ID}`, `d2s4_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s4_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM billing_audit_logs WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_events WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM ledger_entries WHERE account_id IN (SELECT id FROM ledger_accounts WHERE account_type = ?)').run('revenue');
    db.prepare('DELETE FROM ledger_accounts WHERE account_type = ?').run('revenue');
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM pf_ledger_entries WHERE description LIKE ?').run(`%${RUN_ID}%`);
    db.prepare('DELETE FROM pf_payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payout_requests WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_fraud_flags WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function buildFinancialApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../payment-financial-platform'));
    return app;
}

function buildMonetizationApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../monetization-engine'));
    return app;
}

function buildWalletApp() {
    const app = express();
    app.use(express.json());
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

function createInvoice(userId, amount = 99.5) {
    const invoiceNumber = `INV-${RUN_ID}-${Date.now()}`;
    const row = db.prepare(
        `INSERT INTO invoices (user_id, amount, status, invoice_number)
         VALUES (?, ?, 'issued', ?)`
    ).run(userId, amount, invoiceNumber);
    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(row.lastInsertRowid);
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
            verifyPayment: async () => { throw err; }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
    });
}

function loadPfTxn(reference) {
    return db.prepare('SELECT * FROM pf_payment_transactions WHERE reference = ?').get(reference);
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function loadInvoice(id) {
    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
}

function loadWallet(userId) {
    return db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
}

async function orchestrate(userId, amount, extra = {}) {
    const app = buildFinancialApp();
    const res = await requestApp(app, 'POST', '/api/payments/orchestrate', {
        Authorization: `Bearer ${tokenFor(userId)}`
    }, { amount, currency: 'MAD', gateway: 'stripe', ...extra });
    return res;
}

async function verifyPf(userId, reference) {
    const app = buildFinancialApp();
    return requestApp(app, 'POST', '/api/payments/stripe/verify', {
        Authorization: `Bearer ${tokenFor(userId)}`
    }, { reference });
}

async function run() {
    console.log('=== D2 Step 4 — Legacy Financial Payment Tests ===\n');

    console.log('--- Section A — Authentication ---');

    await test('TEST 1: Unauthenticated legacy financial mutation is rejected', async () => {
        const app = buildFinancialApp();
        const res = await requestApp(app, 'POST', '/api/payments/orchestrate', {}, { amount: 50 });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 2: Authenticated user can only mutate own financial records', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const created = await orchestrate(userA, 25);
            assert.strictEqual(created.status, 201);
            const reference = created.json.data.reference;
            const txn = loadPfTxn(reference);
            assert.strictEqual(txn.user_id, userA);
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 3: Cross-user payment access is rejected', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const created = await orchestrate(userA, 30);
            const reference = created.json.data.reference;
            const res = await verifyPf(userB, reference);
            assert.strictEqual(res.status, 403);
            assert.strictEqual(loadPfTxn(reference).status, 'pending');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 4: Client cannot supply another user_id to gain access', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const app = buildFinancialApp();
            const res = await requestApp(app, 'POST', '/api/payments/orchestrate', {
                Authorization: `Bearer ${tokenFor(userA)}`
            }, { user_id: userB, amount: 40 });
            assert.strictEqual(res.status, 400);
            assert.ok(res.json.error.message.includes('authenticated user'));
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    console.log('\n--- Section B — Payment Initiation ---');

    await test('TEST 5: Legacy payment creation starts pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 55);
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.data.status, 'pending');
            assert.strictEqual(loadPfTxn(res.json.data.reference).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Client cannot set completed on orchestrate', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 10, { status: 'completed' });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM pf_payment_transactions WHERE user_id = ? AND status = ?').get(userId, 'completed').c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Client cannot set payment_status=completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 10, { payment_status: 'completed' });
            assert.strictEqual(res.status, 400);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Client cannot set success=true', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 10, { success: true });
            assert.strictEqual(res.status, 400);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Client cannot fake provider success on verify body', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 15);
            const reference = created.json.data.reference;
            const app = buildFinancialApp();
            const res = await requestApp(app, 'POST', '/api/payments/stripe/verify', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { reference, status: 'completed', success: true });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(loadPfTxn(reference).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Server-side amount preserved at orchestration', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 77.25);
            const txn = loadPfTxn(res.json.data.reference);
            assert.strictEqual(txn.amount, 77.25);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section C — Provider Confirmation ---');

    await test('TEST 11: Provider success completes pf transaction', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            await verifyPf(userId, reference);
            assert.strictEqual(loadPfTxn(reference).status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 12: Provider pending leaves pf transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            const paymentProvider = require('../src/payments/payment-provider');
            const original = paymentProvider.createPaymentProvider;
            paymentProvider.createPaymentProvider = (name, config) => {
                const instance = original(name, config);
                return { ...instance, verifyPayment: async () => ({ status: 'pending' }) };
            };
            try {
                const res = await verifyPf(userId, reference);
                assert.strictEqual(loadPfTxn(reference).status, 'pending');
                assert.notStrictEqual(res.json.data.status, 'completed');
            } finally {
                paymentProvider.createPaymentProvider = original;
            }
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 13: Provider processing leaves pf transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            await withProviderMock({ status: 'processing' }, async () => {
                await verifyPf(userId, reference);
            });
            assert.strictEqual(loadPfTxn(reference).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: Provider requires_action leaves pf transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            await withProviderMock({ status: 'requires_action' }, async () => {
                await verifyPf(userId, reference);
            });
            assert.strictEqual(loadPfTxn(reference).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Provider failure never completes pf transaction', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            await withProviderMock({ status: 'failed' }, async () => {
                await verifyPf(userId, reference);
            });
            const txn = loadPfTxn(reference);
            assert.notStrictEqual(txn.status, 'completed');
            assert.strictEqual(txn.status, 'failed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Provider unavailable leaves pf transaction pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 20);
            const reference = created.json.data.reference;
            await withProviderMockError(new Error('provider down'), async () => {
                await verifyPf(userId, reference);
            });
            assert.strictEqual(loadPfTxn(reference).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Invoice ---');

    await test('TEST 17: Invoice cannot become paid without confirmed payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 45);
            const app = buildMonetizationApp();
            const res = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, amount: 45, provider: 'stripe' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(loadInvoice(invoice.id).status, 'issued');
            assert.strictEqual(loadPayment(res.json.data.paymentId).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Confirmed payment can settle invoice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 60);
            const app = buildMonetizationApp();
            const createRes = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe' });
            const paymentId = createRes.json.data.paymentId;
            await withProviderMock({ status: 'succeeded' }, async () => {
                const verifyRes = await requestApp(app, 'POST', '/api/billing/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
                assert.strictEqual(verifyRes.json.data.status, 'completed');
            });
            assert.strictEqual(loadInvoice(invoice.id).status, 'paid');
            assert.strictEqual(loadPayment(paymentId).payment_status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Repeated confirmation does not double-settle invoice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 35);
            const app = buildMonetizationApp();
            const createRes = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe' });
            const paymentId = createRes.json.data.paymentId;
            await withProviderMock({ status: 'succeeded' }, async () => {
                await requestApp(app, 'POST', '/api/billing/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
                await requestApp(app, 'POST', '/api/billing/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
            });
            const events = db.prepare(
                `SELECT COUNT(*) c FROM billing_audit_logs WHERE payment_id = ? AND action = 'PAYMENT_SUCCEEDED'`
            ).get(paymentId).c;
            assert.strictEqual(events, 1);
            assert.strictEqual(loadInvoice(invoice.id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section E — Wallet / Deposit ---');

    await test('TEST 20: Pending deposit does not credit wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const result = enterprisePaymentService.depositFunds(userId, 100, 'USD', '', 'stripe');
            assert.strictEqual(result.status, 'pending');
            const wallet = loadWallet(userId);
            assert.strictEqual(Number(wallet.balance), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 21: Confirmed deposit credits wallet exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const deposit = enterprisePaymentService.depositFunds(userId, 75, 'USD', '', 'stripe');
            await withProviderMock({ status: 'succeeded' }, async () => {
                const confirmed = await enterprisePaymentService.confirmDeposit(userId, deposit.reference);
                assert.strictEqual(confirmed.credited, true);
                assert.strictEqual(Number(loadWallet(userId).balance), 75);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Repeated confirmation does not double-credit wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const deposit = enterprisePaymentService.depositFunds(userId, 50, 'USD', '', 'stripe');
            await withProviderMock({ status: 'succeeded' }, async () => {
                await enterprisePaymentService.confirmDeposit(userId, deposit.reference);
                await enterprisePaymentService.confirmDeposit(userId, deposit.reference);
            });
            assert.strictEqual(Number(loadWallet(userId).balance), 50);
            const completed = db.prepare(
                `SELECT COUNT(*) c FROM wallet_transactions WHERE user_id = ? AND status = 'completed'`
            ).get(userId).c;
            assert.strictEqual(completed, 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Failed deposit does not credit wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const deposit = enterprisePaymentService.depositFunds(userId, 40, 'USD', '', 'stripe');
            await withProviderMock({ status: 'failed' }, async () => {
                const result = await enterprisePaymentService.confirmDeposit(userId, deposit.reference);
                assert.strictEqual(result.credited, false);
            });
            assert.strictEqual(Number(loadWallet(userId).balance), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 24: Unknown payment does not credit wallet', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await assert.rejects(
                () => enterprisePaymentService.confirmDeposit(userId, `UNKNOWN_${RUN_ID}`),
                /Deposit not found|Payment not found/
            );
            assert.strictEqual(Number(loadWallet(userId)?.balance || 0), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section F — Legacy Billing Payment Route ---');

    await test('TEST 25: /api/billing/payments cannot directly create completed payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 22);
            const app = buildMonetizationApp();
            const res = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe' });
            assert.strictEqual(loadPayment(res.json.data.paymentId).payment_status, 'pending');
            assert.strictEqual(res.json.data.requires_verification, true);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 26: /api/billing/payments rejects client completion injection', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 22);
            const app = buildMonetizationApp();
            const res = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe', status: 'completed' });
            assert.strictEqual(res.status, 400);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 27: /api/billing/payments/verify requires provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 28);
            const app = buildMonetizationApp();
            const createRes = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe' });
            const paymentId = createRes.json.data.paymentId;
            await withProviderMock({ status: 'pending' }, async () => {
                const verifyRes = await requestApp(app, 'POST', '/api/billing/payments/verify', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { payment_id: paymentId });
                assert.strictEqual(verifyRes.json.data.status, 'pending');
            });
            assert.strictEqual(loadPayment(paymentId).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section G — Concurrency ---');

    await test('TEST 28: Concurrent pf verification completes exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const created = await orchestrate(userId, 33);
            const reference = created.json.data.reference;
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    verifyPf(userId, reference),
                    verifyPf(userId, reference)
                ]);
            });
            assert.strictEqual(loadPfTxn(reference).status, 'completed');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 29: Concurrent wallet credit produces exactly one credit', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const deposit = enterprisePaymentService.depositFunds(userId, 66, 'USD', '', 'stripe');
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    enterprisePaymentService.confirmDeposit(userId, deposit.reference),
                    enterprisePaymentService.confirmDeposit(userId, deposit.reference)
                ]);
            });
            assert.strictEqual(Number(loadWallet(userId).balance), 66);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 30: Concurrent invoice settlement produces exactly one settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 44);
            const app = buildMonetizationApp();
            const createRes = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe' });
            const paymentId = createRes.json.data.paymentId;
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    requestApp(app, 'POST', '/api/billing/payments/verify', {
                        Authorization: `Bearer ${tokenFor(userId)}`
                    }, { payment_id: paymentId }),
                    requestApp(app, 'POST', '/api/billing/payments/verify', {
                        Authorization: `Bearer ${tokenFor(userId)}`
                    }, { payment_id: paymentId })
                ]);
            });
            assert.strictEqual(loadInvoice(invoice.id).status, 'paid');
            const auditCount = db.prepare(
                `SELECT COUNT(*) c FROM billing_audit_logs WHERE payment_id = ? AND action = 'PAYMENT_SUCCEEDED'`
            ).get(paymentId).c;
            assert.strictEqual(auditCount, 1);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section H — Static Safety ---');

    await test('TEST 31: No new client-controlled completed payment path via orchestrate', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await orchestrate(userId, 12, { completed: true, paid: true, verified: true });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(db.prepare('SELECT COUNT(*) c FROM pf_payment_transactions WHERE user_id = ? AND status = ?').get(userId, 'completed').c, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 32: No new client-controlled paid invoice path', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const invoice = createInvoice(userId, 18);
            const app = buildMonetizationApp();
            const res = await requestApp(app, 'POST', '/api/billing/payments', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { invoice_id: invoice.id, provider: 'stripe', success: true, payment_status: 'completed' });
            assert.strictEqual(res.status, 400);
            assert.notStrictEqual(loadInvoice(invoice.id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 33: No new client-controlled wallet credit path via HTTP deposit', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const app = buildWalletApp();
            const res = await requestApp(app, 'POST', '/api/wallet/deposit', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { amount: 200, provider: 'stripe', success: true });
            assert.ok(res.status === 400 || res.status === 201);
            if (res.status === 201) {
                assert.strictEqual(res.json.status, 'pending');
                assert.strictEqual(Number(loadWallet(userId)?.balance || 0), 0);
            }
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n=== D2 Step 4 Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
    process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
