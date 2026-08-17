/**
 * D2 Step 6 — Marketplace payment hardening tests
 *
 * Run: node test/d2-step6-marketplace-payment-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step6_test_secret';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const marketplaceService = require('../marketplace-service');
const { assertProductionProviderReady } = require('../src/payments/provider-production-guard');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let productSeq = 0;
let providerMock = null;
let providerMockError = null;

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
        `INSERT OR IGNORE INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', ?)`
    ).run(userId, `D2S6 ${RUN_ID}`, `d2s6_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s6_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM marketplace_revenue_shares WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM order_tracking WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM orders WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM customer_addresses WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payment_fraud_flags WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM refunds WHERE transaction_id IN (SELECT id FROM payment_transactions WHERE user_id = ?)').run(userId);
    db.prepare('DELETE FROM payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function seedProduct(price = 100) {
    productSeq += 1;
    const r = db.prepare(
        `INSERT INTO products (name, price, currency, status)
         VALUES (?, ?, 'MAD', 'active')`
    ).run(`D2S6 Product ${RUN_ID}_${productSeq}`, price);
    return r.lastInsertRowid;
}

function seedAddress(userId) {
    marketplaceService.addAddress(userId, 'Test Buyer', '0612345678', 'Morocco', 'Casablanca', '123 Test St', '20000');
    return db.prepare(
        'SELECT id FROM customer_addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1'
    ).get(userId).id;
}

function buildMarketplaceOrder(userId, productPrice = 100) {
    const productId = seedProduct(productPrice);
    marketplaceService.addToCart(userId, productId, null, 1);
    const addressId = seedAddress(userId);
    return marketplaceService.initiateMarketplaceOrder(userId, addressId, { provider: 'stripe' });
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

function buildMarketplaceApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/marketplace/marketplace-order-routes'));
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

function loadOrder(id) {
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
}

function loadPaymentTxn(transactionId) {
    return db.prepare('SELECT * FROM payment_transactions WHERE transaction_id = ?').get(transactionId);
}

function revenueShareCount(orderId) {
    return db.prepare('SELECT COUNT(*) c FROM marketplace_revenue_shares WHERE order_id = ?').get(orderId).c;
}

async function run() {
    console.log('=== D2 Step 6 — Marketplace Payment Tests ===\n');

    console.log('--- Section A — Authentication ---');

    await test('TEST 1: Unauthenticated marketplace order payment rejected', async () => {
        const app = buildMarketplaceApp();
        const res = await requestApp(app, 'POST', '/api/orders/1/pay/verify', {}, {});
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 2: User A cannot pay User B marketplace order', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const order = buildMarketplaceOrder(userB);
            const app = buildMarketplaceApp();
            const res = await requestApp(app, 'POST', `/api/orders/${order.orderId}/pay/verify`, {
                Authorization: `Bearer ${tokenFor(userA)}`
            });
            assert.strictEqual(res.status, 403);
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
            assert.strictEqual(revenueShareCount(order.orderId), 0);
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 3: Client user_id cannot override authenticated identity', async () => {
        const userId = nextUserId();
        const otherId = nextUserId();
        createUser(userId);
        createUser(otherId);
        try {
            const order = buildMarketplaceOrder(userId);
            const app = buildMarketplaceApp();
            const res = await requestApp(app, 'POST', `/api/orders/${order.orderId}/pay/verify`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { user_id: otherId, success: true });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
            cleanupUser(otherId);
        }
    });

    await test('TEST 4: Seller cannot impersonate buyer on order create', async () => {
        const buyerId = nextUserId();
        const sellerId = nextUserId();
        createUser(buyerId);
        createUser(sellerId);
        try {
            const productId = seedProduct(50);
            marketplaceService.addToCart(buyerId, productId, null, 1);
            const addressId = seedAddress(buyerId);
            assert.throws(
                () => marketplaceService.resolveAuthenticatedUserId(sellerId, { buyer_id: buyerId }),
                /cannot override/
            );
            const order = marketplaceService.initiateMarketplaceOrder(buyerId, addressId);
            assert.strictEqual(Number(loadOrder(order.orderId).user_id), buyerId);
        } finally {
            cleanupUser(buyerId);
            cleanupUser(sellerId);
        }
    });

    console.log('\n--- Section B — Order Initiation ---');

    await test('TEST 5: New marketplace order is Pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.strictEqual(loadOrder(order.orderId).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: Payment is pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.strictEqual(order.payment_status, 'pending');
            assert.strictEqual(loadPaymentTxn(order.transaction_id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 7: Client cannot force Paid on order create', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            assert.throws(
                () => marketplaceService.initiateMarketplaceOrder(userId, seedAddress(userId), { status: 'paid' }),
                /Client cannot/
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 8: Client cannot force completed on verify route', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            const app = buildMarketplaceApp();
            const res = await requestApp(app, 'POST', `/api/orders/${order.orderId}/pay/verify`, {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { status: 'completed', success: true });
            assert.strictEqual(res.status, 400);
            assert.notStrictEqual(loadOrder(order.orderId).payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 9: Client amount is ignored on HTTP order create', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const productId = seedProduct(75);
            marketplaceService.addToCart(userId, productId, null, 1);
            const addressId = seedAddress(userId);
            const app = buildMarketplaceApp();
            const res = await requestApp(app, 'POST', '/api/orders', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { address_id: addressId, total_amount: 1, amount: 1, price: 1 });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.total_amount, 75);
            assert.strictEqual(loadOrder(res.json.orderId).total_amount, 75);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Server order amount is authoritative', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId, 120);
            const txn = loadPaymentTxn(order.transaction_id);
            assert.strictEqual(txn.amount, 120);
            assert.strictEqual(loadOrder(order.orderId).total_amount, 120);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section C — Provider Verification ---');

    for (const [label, mockStatus, expectPaid] of [
        ['TEST 11: Provider succeeded → Paid', { status: 'succeeded' }, true],
        ['TEST 12: Provider completed → Paid', { status: 'completed' }, true],
        ['TEST 13: Provider 00 → Paid', { status: '00' }, true],
        ['TEST 14: Provider pending → Pending', { status: 'pending' }, false],
        ['TEST 15: Provider processing → Pending', { status: 'processing' }, false],
        ['TEST 16: Provider requires_action → Pending', { status: 'requires_action' }, false],
        ['TEST 17: Provider failed → not Paid', { status: 'failed' }, false],
    ]) {
        await test(label, async () => {
            const userId = nextUserId();
            createUser(userId);
            try {
                const order = buildMarketplaceOrder(userId);
                await withProviderMock(mockStatus, async () => {
                    await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                });
                const row = loadOrder(order.orderId);
                if (expectPaid) {
                    assert.strictEqual(row.payment_status, 'paid');
                    assert.strictEqual(row.status, 'completed');
                } else {
                    assert.notStrictEqual(row.payment_status, 'paid');
                }
            } finally {
                cleanupUser(userId);
            }
        });
    }

    await test('TEST 18: Provider unavailable → Pending', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMockError(new Error('provider down'), async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
            assert.strictEqual(revenueShareCount(order.orderId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Settlement ---');

    await test('TEST 19: Confirmed payment settles order', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Confirmed payment performs fulfillment exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            const items = db.prepare('SELECT COUNT(*) c FROM order_items WHERE order_id = ?').get(order.orderId).c;
            assert.strictEqual(items, 1);
            assert.strictEqual(revenueShareCount(order.orderId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 21: Confirmed payment performs seller credit exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId, 200);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            assert.strictEqual(revenueShareCount(order.orderId), 1);
            const share = db.prepare('SELECT * FROM marketplace_revenue_shares WHERE order_id = ?').get(order.orderId);
            assert.ok(share.vendor_earnings > 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Confirmed payment performs commission/revenue exactly once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId, 100);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            const share = db.prepare('SELECT * FROM marketplace_revenue_shares WHERE order_id = ?').get(order.orderId);
            assert.ok(share.platform_fee > 0);
            assert.strictEqual(revenueShareCount(order.orderId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Unconfirmed payment produces no financial settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.strictEqual(revenueShareCount(order.orderId), 0);
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section E — Terminal Protection ---');

    await test('TEST 24: Failed payment cannot become Paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'failed' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            await withProviderMock({ status: 'succeeded' }, async () => {
                const result = await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                assert.strictEqual(result.success, false);
            });
            assert.notStrictEqual(loadOrder(order.orderId).payment_status, 'paid');
            assert.strictEqual(revenueShareCount(order.orderId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 25: Cancelled order cannot become Paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            db.prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ?`).run(order.orderId);
            await assert.rejects(
                () => marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId),
                /cannot be paid/
            );
            assert.strictEqual(revenueShareCount(order.orderId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 26: Refunded order cannot become Paid', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            db.prepare(`UPDATE orders SET payment_status = 'refunded' WHERE id = ?`).run(order.orderId);
            await assert.rejects(
                () => marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId),
                /cannot be paid/
            );
            assert.strictEqual(revenueShareCount(order.orderId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 27: Completed order cannot settle twice', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                const again = await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                assert.ok(again.already_confirmed || again.success);
            });
            assert.strictEqual(revenueShareCount(order.orderId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section F — Race / Idempotency ---');

    await test('TEST 28: Repeated verify → one settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
            });
            assert.strictEqual(revenueShareCount(order.orderId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 29: Concurrent verify → one settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId),
                    marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId)
                ]);
            });
            assert.strictEqual(revenueShareCount(order.orderId), 1);
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 30: Concurrent HTTP verify → one settlement', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            const app = buildMarketplaceApp();
            await withProviderMock({ status: 'succeeded' }, async () => {
                await Promise.all([
                    requestApp(app, 'POST', `/api/orders/${order.orderId}/pay/verify`, {
                        Authorization: `Bearer ${tokenFor(userId)}`
                    }),
                    requestApp(app, 'POST', `/api/orders/${order.orderId}/pay/verify`, {
                        Authorization: `Bearer ${tokenFor(userId)}`
                    })
                ]);
            });
            assert.strictEqual(revenueShareCount(order.orderId), 1);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section G — Ownership ---');

    await test('TEST 31: User A cannot verify User B payment', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const order = buildMarketplaceOrder(userB);
            await assert.rejects(
                () => marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userA),
                /Forbidden/
            );
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 32: User A cannot change User B order status', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const order = buildMarketplaceOrder(userB);
            assert.throws(
                () => marketplaceService.updateOrderStatus(order.orderId, 'shipped', 'x', null, userA),
                /Forbidden/
            );
            assert.strictEqual(loadOrder(order.orderId).status, 'pending');
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 33: Client cannot change seller/buyer identity on create', async () => {
        const userId = nextUserId();
        const imposter = nextUserId();
        createUser(userId);
        createUser(imposter);
        try {
            assert.throws(
                () => marketplaceService.resolveAuthenticatedUserId(userId, { userId: imposter }),
                /cannot override/
            );
        } finally {
            cleanupUser(userId);
            cleanupUser(imposter);
        }
    });

    console.log('\n--- Section H — Provider Configuration ---');

    await test('TEST 34: Production + missing provider configuration → fail closed', async () => {
        const prevEnv = process.env.NODE_ENV;
        const prevAllow = process.env.PAYMENT_ALLOW_MOCK;
        process.env.NODE_ENV = 'production';
        delete process.env.PAYMENT_ALLOW_MOCK;
        try {
            assert.throws(
                () => assertProductionProviderReady('stripe', {}, { stripe: null }),
                /PROVIDER_NOT_CONFIGURED|PROVIDER_MOCK_DISABLED/
            );
            const userId = nextUserId();
            createUser(userId);
            try {
                const order = buildMarketplaceOrder(userId);
                const result = await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                assert.strictEqual(result.success, false);
                assert.notStrictEqual(loadOrder(order.orderId).payment_status, 'paid');
            } finally {
                cleanupUser(userId);
            }
        } finally {
            process.env.NODE_ENV = prevEnv;
            if (prevAllow !== undefined) process.env.PAYMENT_ALLOW_MOCK = prevAllow;
        }
    });

    await test('TEST 35: Production + mock provider → financial operation rejected', async () => {
        const prevEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            const { createPaymentProvider } = require('../src/payments/payment-provider');
            assert.throws(
                () => createPaymentProvider('stripe', { apiKey: 'sk_test_x' }),
                /PROVIDER_MOCK_DISABLED/
            );
        } finally {
            process.env.NODE_ENV = prevEnv;
        }
    });

    await test('TEST 36: Test mock provider remains functional', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            await withProviderMock({ status: 'succeeded' }, async () => {
                const result = await marketplaceService.confirmMarketplaceOrderPayment(order.orderId, userId);
                assert.strictEqual(result.success, true);
            });
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'paid');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section I — Static Security ---');

    await test('TEST 37: No direct Paid transition during order creation', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.strictEqual(loadOrder(order.orderId).status, 'pending');
            assert.strictEqual(loadOrder(order.orderId).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 38: No direct completed payment without provider', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.throws(
                () => marketplaceService.createOrder(userId, seedAddress(userId), 99),
                /disabled \(D2 Step 6\)/
            );
            assert.strictEqual(loadPaymentTxn(order.transaction_id).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 39: Status route blocks paid/completed injection', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const order = buildMarketplaceOrder(userId);
            assert.throws(
                () => marketplaceService.updateOrderStatus(order.orderId, 'paid', null, null, userId),
                /provider verification/
            );
            assert.strictEqual(loadOrder(order.orderId).status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n=== D2 Step 6 Test Summary ===');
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
