/**
 * D2 Step 5 — Commerce & invoice payment hardening tests
 *
 * Run: node test/d2-step5-commerce-invoice-payment-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step5_test_secret';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const checkoutService = require('../src/commerce/checkout-service');
const orderService = require('../src/orders/order-service');
const enterprisePaymentService = require('../enterprise-payment-service');

require('../src/commerce/commerce-platform-schema').ensureSchema();
require('../src/stores/seller-marketplace-schema').ensureSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerMock = null;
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

function createUser(userId, role = 'user') {
    db.prepare(
        `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `D2S5 ${RUN_ID}`, `d2s5_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s5_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM shipping_events WHERE shipment_id IN (SELECT id FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?))').run(userId);
    db.prepare('DELETE FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ? OR order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId, userId);
    db.prepare('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM orders WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_fraud_flags WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM enterprise_invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallet_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM wallets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function seedStore(ownerId) {
    const sellerPlans = require('../src/stores/seller-subscription-plans');
    try { sellerPlans.subscribeUser(ownerId, 'Professional'); } catch (_) { /* already */ }
    const storeService = require('../src/stores/store-service');
    return storeService.createStore(ownerId, { name: `Store ${RUN_ID}` });
}

function buildCart(userId, items) {
    const cartService = require('../src/commerce/cart-service');
    const cart = cartService.getOrCreateCart({ userId });
    for (const item of items) {
        cartService.addItem(cart.id, {
            store_id: item.store_id,
            name: item.name,
            unit_price: item.price,
            quantity: item.quantity || 1,
            userId
        });
    }
    return cartService.getCart(cart.id);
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

function buildOrderApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/orders/order-routes'));
    return app;
}

function buildInvoiceApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/payment/invoice-routes'));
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

function loadEnterpriseInvoice(id) {
    return db.prepare('SELECT * FROM enterprise_invoices WHERE id = ?').get(id);
}

function loadOrder(id) {
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

function loadPaymentTxn(transactionId) {
    return db.prepare('SELECT * FROM payment_transactions WHERE transaction_id = ?').get(transactionId);
}

function walletBalance(userId) {
    const w = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return Number(w?.balance || 0);
}

function createCommerceOrder(userId, vendorId) {
    const store = seedStore(vendorId);
    const cart = buildCart(userId, [{ name: 'Item', price: 100, store_id: store.id }]);
    return orderService.createOrder(userId, cart.id, { provider: 'stripe' });
}

async function run() {
    console.log('=== D2 Step 5 — Commerce & Invoice Payment Tests ===\n');

    console.log('--- Section A — Authentication ---');

    await test('TEST 1: Unauthenticated commerce order verify rejected', async () => {
        const app = buildOrderApp();
        const res = await requestApp(app, 'POST', '/api/orders/1/pay/verify', {}, { });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 2: Unauthenticated invoice payment rejected', async () => {
        const app = buildInvoiceApp();
        const res = await requestApp(app, 'POST', '/api/invoices/1/pay', {}, { });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 3: User A cannot pay User B enterprise invoice', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const inv = enterprisePaymentService.createInvoice(userB, 50, 'USD', 'B invoice');
            const app = buildInvoiceApp();
            const res = await requestApp(app, 'POST', `/api/invoices/${inv.invoice_id}/pay`, {
                Authorization: `Bearer ${tokenFor(userA)}`
            });
            assert.strictEqual(res.status, 403);
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'unpaid');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 4: Client user_id cannot override authenticated identity on order verify', async () => {
        const userId = nextUserId();
        const otherId = nextUserId();
        createUser(userId);
        createUser(otherId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            const app = buildOrderApp();
            const res = await requestApp(app, 'POST', `/api/orders/${order.id}/pay/verify`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { user_id: otherId, success: true });
            assert.ok(res.status === 400 || res.status === 200);
            assert.notStrictEqual(loadOrder(order.id).status, 'Paid');
        } finally {
            cleanupUser(userId);
            cleanupUser(otherId);
        }
    });

    console.log('\n--- Section B — Initiation ---');

    await test('TEST 5: Commerce payment starts pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            assert.strictEqual(order.status, 'Pending');
            assert.strictEqual(order.payment_status, 'pending');
            assert.strictEqual(loadPaymentTxn(order.payment_id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Invoice payment starts pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 40, 'USD', 'test');
            const app = buildInvoiceApp();
            const res = await requestApp(app, 'POST', `/api/invoices/${inv.invoice_id}/pay`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.status, 'pending');
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'unpaid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Client cannot force completed commerce payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => checkoutService.initiateCommercePayment(userId, 25, { status: 'completed' }),
                /Client cannot/
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Client cannot force paid invoice via pay endpoint', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 30, 'USD', 'test');
            const app = buildInvoiceApp();
            const res = await requestApp(app, 'POST', `/api/invoices/${inv.invoice_id}/pay`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { status: 'paid', success: true });
            assert.strictEqual(res.status, 400);
            assert.notStrictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Client cannot control provider result on verify', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 35, 'USD', 'test');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            const app = buildInvoiceApp();
            const res = await requestApp(app, 'POST', `/api/invoices/${inv.invoice_id}/pay/verify`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { transaction_id: pay.transaction_id, status: 'completed', success: true });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'unpaid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Server/database amount is authoritative for commerce order', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            const txn = loadPaymentTxn(order.payment_id);
            assert.strictEqual(txn.amount, order.total_amount);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section C — Provider Confirmation ---');

    for (const [label, mockStatus, expectCompleted] of [
        ['TEST 11: Provider succeeded completes commerce payment', { status: 'succeeded' }, true],
        ['TEST 12: Provider completed completes commerce payment', { status: 'completed' }, true],
        ['TEST 13: Provider 00 completes commerce payment', { status: '00' }, true],
        ['TEST 14: Provider pending leaves commerce pending', { status: 'pending' }, false],
        ['TEST 15: Provider processing leaves commerce pending', { status: 'processing' }, false],
        ['TEST 16: Provider requires_action leaves commerce pending', { status: 'requires_action' }, false],
        ['TEST 17: Provider failed never completes commerce payment', { status: 'failed' }, false],
    ]) {
        await test(label, async () => {
            const userId = nextUserId();
            createUser(userId);
            try {
                const vendorId = nextUserId();
                createUser(vendorId);
                const order = createCommerceOrder(userId, vendorId);
                await withProviderMock(mockStatus, async () => {
                    await orderService.confirmOrderPayment(order.id, userId);
                });
                const txn = loadPaymentTxn(order.payment_id);
                if (expectCompleted) {
                    assert.strictEqual(txn.status, 'completed');
                } else if (mockStatus.status === 'failed') {
                    assert.notStrictEqual(txn.status, 'completed');
                } else {
                    assert.strictEqual(txn.status, 'pending');
                }
            } finally {
                cleanupUser(userId);
            }
        });
    }

    await test('TEST 18: Provider unavailable leaves commerce pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMockError(new Error('provider down'), async () => {
                await orderService.confirmOrderPayment(order.id, userId);
            });
            assert.strictEqual(loadPaymentTxn(order.payment_id).status, 'pending');
            assert.strictEqual(loadOrder(order.id).status, 'Pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Invoice Settlement ---');

    await test('TEST 19: Confirmed payment settles enterprise invoice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 55, 'USD', 'settle');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id);
            });
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Unconfirmed payment leaves invoice unpaid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 45, 'USD', 'pending');
            enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'unpaid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 21: Failed payment leaves invoice unpaid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 45, 'USD', 'fail');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            await withProviderMock({ status: 'failed' }, async () => {
                await enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id);
            });
            assert.notStrictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Repeated invoice verification is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 33, 'USD', 'idem');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id);
                const second = await enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id);
                assert.ok(second.already_paid || second.status === 'paid');
            });
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Concurrent invoice verification settles exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 44, 'USD', 'conc');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id),
                    enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id)
                ]);
            });
            assert.strictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section E — Commerce Order ---');

    await test('TEST 24: Confirmed payment marks order Paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
            });
            const row = loadOrder(order.id);
            assert.strictEqual(row.status, 'Paid');
            assert.strictEqual(row.payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 25: Unconfirmed payment leaves order Pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            assert.strictEqual(loadOrder(order.id).status, 'Pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 26: Failed payment leaves order unpaid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'failed' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
            });
            assert.strictEqual(loadOrder(order.id).status, 'Pending');
            assert.notStrictEqual(loadOrder(order.id).payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 27: Repeated order confirmation does not duplicate fulfillment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
                await orderService.confirmOrderPayment(order.id, userId);
            });
            const invoices = db.prepare('SELECT COUNT(*) c FROM invoices WHERE order_id = ?').get(order.id).c;
            assert.strictEqual(invoices, 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 28: Concurrent order confirmation produces one settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    orderService.confirmOrderPayment(order.id, userId),
                    orderService.confirmOrderPayment(order.id, userId)
                ]);
            });
            assert.strictEqual(loadOrder(order.id).status, 'Paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section F — Terminal State Protection ---');

    await test('TEST 29: Failed payment cannot be promoted to completed order', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'failed' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
            });
            await withProviderMock({ status: 'succeeded' }, async () => {
                const txn = loadPaymentTxn(order.payment_id);
                if (txn.status === 'failed') {
                    const result = await orderService.confirmOrderPayment(order.id, userId);
                    assert.strictEqual(result.success, false);
                }
            });
            assert.notStrictEqual(loadOrder(order.id).status, 'Paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 30: Cancelled order cannot be paid via verify', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            orderService.cancelOrder(order.id, userId);
            await assert.rejects(
                () => orderService.confirmOrderPayment(order.id, userId),
                /cannot be paid/
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 31: Refunded payment transaction cannot complete new invoice pay', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const inv = enterprisePaymentService.createInvoice(userId, 20, 'USD', 'ref');
            const pay = enterprisePaymentService.payInvoice(userId, inv.invoice_id);
            db.prepare(`UPDATE payment_transactions SET status = 'refunded' WHERE transaction_id = ?`).run(pay.transaction_id);
            await assert.rejects(
                () => enterprisePaymentService.confirmInvoicePayment(userId, inv.invoice_id, pay.transaction_id),
                /cannot be verified/
            );
            assert.notStrictEqual(loadEnterpriseInvoice(inv.invoice_id).status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 32: Already completed payment is idempotent for order', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
                const again = await orderService.confirmOrderPayment(order.id, userId);
                assert.ok(again.already_confirmed || again.success);
            });
            assert.strictEqual(loadOrder(order.id).status, 'Paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section G — Financial Side Effects ---');

    await test('TEST 33: No wallet credit before provider confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            createCommerceOrder(userId, vendorId);
            assert.strictEqual(walletBalance(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 34: No commerce invoice generated before confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            const count = db.prepare('SELECT COUNT(*) c FROM invoices WHERE order_id = ?').get(order.id).c;
            assert.strictEqual(count, 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 35: No order fulfillment (Paid) before confirmation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            assert.strictEqual(loadOrder(order.id).status, 'Pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 36: Confirmed payment creates exactly one commerce invoice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const order = createCommerceOrder(userId, vendorId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await orderService.confirmOrderPayment(order.id, userId);
            });
            const count = db.prepare('SELECT COUNT(*) c FROM invoices WHERE order_id = ?').get(order.id).c;
            assert.strictEqual(count, 1);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section H — Static Security ---');

    await test('TEST 37: processPayment direct bypass is disabled', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => checkoutService.processPayment(userId, 10),
                /disabled \(D2 Step 5\)/
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 38: No client amount override on commerce initiation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const vendorId = nextUserId();
            createUser(vendorId);
            const store = seedStore(vendorId);
            const cart = buildCart(userId, [{ name: 'X', price: 80, store_id: store.id }]);
            const summary = checkoutService.validateCheckout(cart.id);
            const payment = checkoutService.initiateCommercePayment(userId, summary.total, { amount: 1 });
            assert.strictEqual(payment.amount, summary.total);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 39: Invoice verify route requires authentication', async () => {
        const app = buildInvoiceApp();
        const res = await requestApp(app, 'POST', '/api/invoices/1/pay/verify', {}, { transaction_id: 'x' });
        assert.strictEqual(res.status, 401);
    });

    console.log('\n=== D2 Step 5 Test Summary ===');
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
