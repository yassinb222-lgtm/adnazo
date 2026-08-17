/**
 * D2 Step 10 — Final financial security audit tests
 *
 * Run: node test/d2-step10-final-audit-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step10_final_audit_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const sellerPlans = require('../src/stores/seller-subscription-plans');
const storeService = require('../src/stores/store-service');
const sellerMarketplaceFinancial = require('../src/payments/seller-marketplace-financial-service');

reconcilePaymentSchema();
require('../src/stores/seller-marketplace-schema').ensureSchema();
require('../src/revenue/revenue-platform-schema').ensureSchema();

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
let providerVerifyMock = { status: 'succeeded' };
let providerRefundMock = { status: 'succeeded', refundId: 're_step10_mock' };
let providerMockError = null;

function nextUserId() {
    userSeq += 1;
    return 810000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S10 ${RUN_ID}`, `d2s10_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s10_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM seller_promotions WHERE owner_id = ?').run(userId);
    db.prepare('DELETE FROM featured_listings WHERE store_id IN (SELECT id FROM stores WHERE owner_id = ?)').run(userId);
    db.prepare('DELETE FROM stores WHERE owner_id = ?').run(userId);
    db.prepare('DELETE FROM seller_subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM pf_ledger_entries WHERE description LIKE ?').run(`%${userId}%`);
    db.prepare('DELETE FROM pf_payment_transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function loadSellerSub(userId) {
    return db.prepare(
        `SELECT * FROM seller_subscriptions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`
    ).get(userId);
}

function countActivePromos(ownerId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM seller_promotions WHERE owner_id = ? AND status = 'active'`
    ).get(ownerId).c;
}

function loadPfTxn(reference) {
    return db.prepare('SELECT * FROM pf_payment_transactions WHERE reference = ?').get(reference);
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
                return typeof providerVerifyMock === 'function' ? providerVerifyMock() : providerVerifyMock;
            },
            refundPayment: async () => {
                if (providerMockError) throw providerMockError;
                return typeof providerRefundMock === 'function' ? providerRefundMock() : providerRefundMock;
            }
        };
    };
    return Promise.resolve(fn()).finally(() => {
        paymentProvider.createPaymentProvider = original;
        providerMockError = null;
        providerVerifyMock = { status: 'succeeded' };
        providerRefundMock = { status: 'succeeded', refundId: 're_step10_mock' };
    });
}

function buildStoreApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/stores/store-routes'));
    return app;
}

function buildRevenueApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/revenue/revenue-routes'));
    return app;
}

function buildPfApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../payment-financial-platform'));
    return app;
}

function buildSubscriptionApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/subscription/subscription-routes'));
    return app;
}

function requestApp(app, method, route, headers = {}, body = null) {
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
                path: route,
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

function createStoreForUser(userId) {
    sellerPlans.subscribeUser(userId, 'Starter');
    return storeService.createStore(userId, { name: `Store ${RUN_ID} ${userId}` });
}

async function run() {
    console.log('\n=== D2 Step 10 — Final Financial Security Audit Tests ===\n');

    const STORE_SRC = fs.readFileSync(path.join(__dirname, '../src/modules/stores/store-routes.js'), 'utf8');
    const REVENUE_SRC = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
    const PF_SRC = fs.readFileSync(path.join(__dirname, '../payment-financial-platform.js'), 'utf8');
    const PAYMENT_SERVICE_SRC = fs.readFileSync(path.join(__dirname, '../payment-service.js'), 'utf8');
    const CHECKOUT_SRC = fs.readFileSync(path.join(__dirname, '../src/payments/subscription-checkout.js'), 'utf8');
    const SUB_ROUTES_SRC = fs.readFileSync(path.join(__dirname, '../src/modules/subscription/subscription-routes.js'), 'utf8');
    const ENTERPRISE_SRC = fs.readFileSync(path.join(__dirname, '../enterprise-payment-service.js'), 'utf8');
    const JOB_SRC = fs.readFileSync(path.join(__dirname, '../infrastructure/jobs/payment-job.js'), 'utf8');

    console.log('--- Section A — Static freeze & bypass closure ---');

    await test('TEST 1: Paid seller HTTP no longer calls subscribeUser directly', () => {
        assert.doesNotMatch(
            STORE_SRC,
            /router\.post\('\/seller\/subscription'[\s\S]{0,400}subscribeUser\(/
        );
        assert.match(STORE_SRC, /initiateSellerPlanPurchase/);
        assert.match(STORE_SRC, /confirmSellerPlanPurchase/);
    });

    await test('TEST 2: Promotion HTTP no longer activates without confirm', () => {
        assert.doesNotMatch(
            REVENUE_SRC,
            /router\.post\('\/promotions\/purchase'[\s\S]{0,400}purchasePromotion\(/
        );
        assert.match(REVENUE_SRC, /initiatePromotionPurchase/);
        assert.match(REVENUE_SRC, /confirmPromotionPurchase/);
    });

    await test('TEST 3: PF gateway refund uses provider refundPayment, not in-memory mock settle', () => {
        assert.match(PF_SRC, /providerInstance\.refundPayment/);
        assert.match(PF_SRC, /isProviderRefundConfirmed/);
        assert.doesNotMatch(
            PF_SRC,
            /const method = action === "refund" \? "refundPayment"/
        );
    });

    await test('TEST 4: PF local /refunds is disabled 410', () => {
        assert.match(PF_SRC, /LEGACY_PF_REFUND_DISABLED/);
        assert.doesNotMatch(
            PF_SRC,
            /router\.post\("\/refunds"[\s\S]{0,500}UPDATE pf_payment_transactions SET status='refunded'/
        );
    });

    await test('TEST 5: D1 confirmFromProvider remains the canonical paid activation path', () => {
        assert.match(CHECKOUT_SRC, /async function confirmFromProvider/);
        assert.match(CHECKOUT_SRC, /SET status = 'active'/);
        assert.match(CHECKOUT_SRC, /isProviderConfirmed/);
    });

    await test('TEST 6: D1 payment-service.refundPayment remains frozen (not rewritten)', () => {
        assert.match(PAYMENT_SERVICE_SRC, /async function refundPayment/);
        assert.match(PAYMENT_SERVICE_SRC, /Provider refund failed — local refund still recorded/);
    });

    await test('TEST 7: Legacy subscribe and process-renewals remain disabled', () => {
        assert.match(SUB_ROUTES_SRC, /LEGACY_SUBSCRIBE_DISABLED/);
        assert.match(PF_SRC, /LEGACY_RENEWAL_DISABLED/);
        assert.match(PF_SRC, /WEBHOOK_VERIFICATION_REQUIRED/);
    });

    await test('TEST 8: Payment job does not write terminal payment_status directly', () => {
        assert.ok(!JOB_SRC.includes("payment_status = 'completed'"));
        assert.ok(!JOB_SRC.includes("payment_status = 'refunded'"));
        assert.ok(JOB_SRC.includes('paymentService.verifyPayment'));
        assert.ok(JOB_SRC.includes('enterprisePaymentService.refundPayment'));
    });

    await test('TEST 9: Enterprise refund still requires provider confirmation', () => {
        assert.match(ENTERPRISE_SRC, /isProviderRefundConfirmed/);
        assert.match(ENTERPRISE_SRC, /async function refundPayment/);
        assert.match(ENTERPRISE_SRC, /providerInstance\.refundPayment/);
    });

    console.log('\n--- Section B — Authentication & ownership ---');

    await test('TEST 10: Unauthenticated seller subscription is rejected', async () => {
        const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription', {}, { plan_tier: 'Professional' });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 11: Unauthenticated promotion purchase is rejected', async () => {
        const res = await requestApp(buildRevenueApp(), 'POST', '/api/promotions/purchase', {}, {
            store_id: 1,
            promotion_type: 'featured_store'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 12: Seller confirm rejects cross-user payment', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            await withProviderMocks(async () => {
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId: userA,
                    tier: 'Professional'
                });
                const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription/confirm', {
                    Authorization: `Bearer ${tokenFor(userB)}`
                }, { payment_id: initiated.payment_id });
                assert.ok(res.status === 403 || res.status === 404);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'pending');
                assert.ok(!loadSellerSub(userA) || loadSellerSub(userA).plan_tier !== 'Professional');
            });
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 13: Client identity override is rejected on seller subscribe', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        try {
            const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription', {
                Authorization: `Bearer ${tokenFor(userA)}`
            }, { plan_tier: 'Professional', user_id: userB });
            assert.strictEqual(res.status, 400);
        } finally {
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    console.log('\n--- Section C — Seller subscription terminal state ---');

    await test('TEST 14: Paid seller subscribe creates pending payment only', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_tier: 'Professional' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(res.json.payment_status, 'pending');
            assert.strictEqual(loadPayment(res.json.payment_id).payment_status, 'pending');
            const active = loadSellerSub(userId);
            assert.ok(!active || active.plan_tier === 'Free');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: Client cannot inject completed seller subscription', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_tier: 'Professional', status: 'active', success: true, payment_status: 'completed' });
            assert.strictEqual(res.status, 400);
            assert.ok(!loadSellerSub(userId) || loadSellerSub(userId).plan_tier === 'Free');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 16: Free seller plan activates without payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(buildStoreApp(), 'POST', '/api/seller/subscription', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_tier: 'Free' });
            assert.ok(res.status === 200 || res.status === 201);
            assert.strictEqual(res.json.free, true);
            assert.strictEqual(loadSellerSub(userId).plan_tier, 'Free');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Unconfirmed seller payment does not activate paid plan', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'pending' };
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId,
                    tier: 'Business'
                });
                const result = await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'pending');
                assert.ok(!loadSellerSub(userId) || loadSellerSub(userId).plan_tier !== 'Business');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Provider-confirmed seller purchase activates once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId,
                    tier: 'Professional'
                });
                const result = await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'completed');
                assert.strictEqual(loadSellerSub(userId).plan_tier, 'Professional');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Seller confirm is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId,
                    tier: 'Starter'
                });
                await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                const second = await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(second.already_confirmed, true);
                const count = db.prepare(
                    `SELECT COUNT(*) AS c FROM seller_subscriptions WHERE user_id = ? AND status = 'active'`
                ).get(userId).c;
                assert.strictEqual(count, 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Provider failure does not activate seller plan', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'failed' };
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId,
                    tier: 'Enterprise'
                });
                const result = await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, false);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'failed');
                assert.ok(!loadSellerSub(userId) || loadSellerSub(userId).plan_tier !== 'Enterprise');
            });
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section D — Promotion purchase terminal state ---');

    await test('TEST 21: Promotion purchase HTTP is pending only', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const store = createStoreForUser(userId);
            const res = await requestApp(buildRevenueApp(), 'POST', '/api/promotions/purchase', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { store_id: store.id, promotion_type: 'featured_store' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(res.json.payment_status, 'pending');
            assert.strictEqual(countActivePromos(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 22: Client cannot force promotion paid/active', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const store = createStoreForUser(userId);
            const res = await requestApp(buildRevenueApp(), 'POST', '/api/promotions/purchase', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {
                store_id: store.id,
                promotion_type: 'homepage',
                status: 'active',
                paid: true,
                success: true
            });
            assert.strictEqual(res.status, 400);
            assert.strictEqual(countActivePromos(userId), 0);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 23: Unconfirmed promotion does not record price_paid active row', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                providerVerifyMock = { status: 'requires_action' };
                const store = createStoreForUser(userId);
                const initiated = await sellerMarketplaceFinancial.initiatePromotionPurchase({
                    userId,
                    storeId: store.id,
                    promotionType: 'premium_badge'
                });
                const result = await sellerMarketplaceFinancial.confirmPromotionPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, false);
                assert.strictEqual(countActivePromos(userId), 0);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 24: Provider-confirmed promotion activates once', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                const store = createStoreForUser(userId);
                const initiated = await sellerMarketplaceFinancial.initiatePromotionPurchase({
                    userId,
                    storeId: store.id,
                    promotionType: 'featured_store'
                });
                const result = await sellerMarketplaceFinancial.confirmPromotionPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(result.success, true);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'completed');
                assert.strictEqual(countActivePromos(userId), 1);
                const second = await sellerMarketplaceFinancial.confirmPromotionPurchase({
                    userId,
                    paymentId: initiated.payment_id
                });
                assert.strictEqual(second.already_confirmed, true);
                assert.strictEqual(countActivePromos(userId), 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 25: Promotion catalog price is server-authoritative', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const store = createStoreForUser(userId);
            const initiated = await sellerMarketplaceFinancial.initiatePromotionPurchase({
                userId,
                storeId: store.id,
                promotionType: 'homepage',
                amount: 0.01
            });
            assert.strictEqual(Number(loadPayment(initiated.payment_id).amount), 49.99);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section E — PF refund provider gate ---');

    await test('TEST 26: PF /api/refunds returns 410 and does not mutate', async () => {
        const userId = nextUserId();
        createUser(userId);
        const reference = `pf-ref-${RUN_ID}-${userId}`;
        db.prepare(
            `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
             VALUES (?, 80, 'MAD', 'stripe', 'completed', ?)`
        ).run(userId, reference);
        try {
            const res = await requestApp(buildPfApp(), 'POST', '/api/refunds', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { reference });
            assert.strictEqual(res.status, 410);
            assert.strictEqual(res.json.error.code, 'LEGACY_PF_REFUND_DISABLED');
            assert.strictEqual(loadPfTxn(reference).status, 'completed');
        } finally {
            db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
            cleanupUser(userId);
        }
    });

    await test('TEST 27: PF gateway refund without provider confirmation stays completed', async () => {
        const userId = nextUserId();
        createUser(userId);
        const reference = `pf-norefund-${RUN_ID}-${userId}`;
        db.prepare(
            `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
             VALUES (?, 40, 'MAD', 'stripe', 'completed', ?)`
        ).run(userId, reference);
        try {
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'pending' };
                const res = await requestApp(buildPfApp(), 'POST', '/api/payments/stripe/refund', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { reference });
                assert.ok(res.status === 200 || res.status === 202);
                assert.notStrictEqual(loadPfTxn(reference).status, 'refunded');
            });
        } finally {
            db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
            cleanupUser(userId);
        }
    });

    await test('TEST 28: PF gateway refund with provider confirmation is idempotent', async () => {
        const userId = nextUserId();
        createUser(userId);
        const reference = `pf-okrefund-${RUN_ID}-${userId}`;
        db.prepare(
            `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
             VALUES (?, 25, 'MAD', 'stripe', 'completed', ?)`
        ).run(userId, reference);
        try {
            await withProviderMocks(async () => {
                const first = await requestApp(buildPfApp(), 'POST', '/api/payments/stripe/refund', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { reference });
                assert.strictEqual(first.json.data.status, 'refunded');
                assert.strictEqual(loadPfTxn(reference).status, 'refunded');
                const second = await requestApp(buildPfApp(), 'POST', '/api/payments/stripe/refund', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { reference });
                assert.strictEqual(second.json.data.already_refunded, true);
                assert.strictEqual(loadPfTxn(reference).status, 'refunded');
            });
        } finally {
            db.prepare('DELETE FROM pf_ledger_entries WHERE description LIKE ?').run(`%${reference}%`);
            db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
            cleanupUser(userId);
        }
    });

    await test('TEST 29: PF gateway refund enforces ownership', async () => {
        const userA = nextUserId();
        const userB = nextUserId();
        createUser(userA);
        createUser(userB);
        const reference = `pf-own-${RUN_ID}-${userA}`;
        db.prepare(
            `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
             VALUES (?, 15, 'MAD', 'stripe', 'completed', ?)`
        ).run(userA, reference);
        try {
            const res = await requestApp(buildPfApp(), 'POST', '/api/payments/stripe/refund', {
                Authorization: `Bearer ${tokenFor(userB)}`
            }, { reference });
            assert.strictEqual(res.status, 403);
            assert.strictEqual(loadPfTxn(reference).status, 'completed');
        } finally {
            db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
            cleanupUser(userA);
            cleanupUser(userB);
        }
    });

    await test('TEST 30: Client cannot inject refunded status on PF refund', async () => {
        const userId = nextUserId();
        createUser(userId);
        const reference = `pf-inject-${RUN_ID}-${userId}`;
        db.prepare(
            `INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference)
             VALUES (?, 12, 'MAD', 'stripe', 'completed', ?)`
        ).run(userId, reference);
        try {
            await withProviderMocks(async () => {
                providerRefundMock = { status: 'pending' };
                const res = await requestApp(buildPfApp(), 'POST', '/api/payments/stripe/refund', {
                    Authorization: `Bearer ${tokenFor(userId)}`
                }, { reference, status: 'refunded', refunded: true, success: true });
                assert.strictEqual(res.status, 400);
                assert.strictEqual(loadPfTxn(reference).status, 'completed');
            });
        } finally {
            db.prepare('DELETE FROM pf_payment_transactions WHERE reference = ?').run(reference);
            cleanupUser(userId);
        }
    });

    console.log('\n--- Section F — Disabled legacy & canonical D1 ---');

    await test('TEST 31: POST /api/subscribe remains 410', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const res = await requestApp(buildSubscriptionApp(), 'POST', '/api/subscribe', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: 1 });
            assert.strictEqual(res.status, 410);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 32: POST /api/billing/process-renewals remains 410', async () => {
        const res = await requestApp(buildPfApp(), 'POST', '/api/billing/process-renewals', {}, {});
        assert.strictEqual(res.status, 410);
        assert.strictEqual(res.json.error, 'LEGACY_RENEWAL_DISABLED');
    });

    await test('TEST 33: Unsigned PF webhook remains 403', async () => {
        const res = await requestApp(buildPfApp(), 'POST', '/api/payments/webhook', {}, {
            event_type: 'payment_succeeded',
            payload: { reference: 'x' }
        });
        assert.strictEqual(res.status, 403);
    });

    await test('TEST 34: Canonical checkout still requires provider confirmation to activate', () => {
        const initiateFn = CHECKOUT_SRC.slice(
            CHECKOUT_SRC.indexOf('async function initiateCheckout'),
            CHECKOUT_SRC.indexOf('async function confirmFromProvider')
        );
        assert.match(CHECKOUT_SRC, /WHERE id = \? AND payment_status = 'pending'/);
        assert.match(CHECKOUT_SRC, /if \(!isProviderConfirmed\(providerVerification\)\)/);
        assert.doesNotMatch(initiateFn, /SET status = 'active'/);
    });

    await test('TEST 35: Wallet deposit confirm still goes through enterprise verifyPayment', () => {
        assert.match(ENTERPRISE_SRC, /async function confirmDeposit/);
        assert.match(ENTERPRISE_SRC, /const verifyResult = await verifyPayment\(userId, paymentTransactionId\)/);
    });

    await test('TEST 36: Recurring scheduler does not extend end_date itself', () => {
        const schedulerSrc = fs.readFileSync(
            path.join(__dirname, '../src/payments/recurring-billing-scheduler.js'),
            'utf8'
        );
        assert.doesNotMatch(schedulerSrc, /UPDATE subscriptions[\s\S]*?end_date\s*=/i);
        assert.match(schedulerSrc, /initiateRenewal/);
    });

    console.log('\n--- Section G — Race / regression ---');

    await test('TEST 37: Concurrent seller confirms settle a single completed payment', async () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            await withProviderMocks(async () => {
                const initiated = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
                    userId,
                    tier: 'Professional'
                });
                const [a, b] = await Promise.all([
                    sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                        userId,
                        paymentId: initiated.payment_id
                    }),
                    sellerMarketplaceFinancial.confirmSellerPlanPurchase({
                        userId,
                        paymentId: initiated.payment_id
                    })
                ]);
                assert.ok(a.success && b.success);
                assert.strictEqual(loadPayment(initiated.payment_id).payment_status, 'completed');
                const completedCount = db.prepare(
                    `SELECT COUNT(*) AS c FROM payments WHERE id = ? AND payment_status = 'completed'`
                ).get(initiated.payment_id).c;
                assert.strictEqual(completedCount, 1);
            });
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 38: Internal subscribeUser fixture still works for tests (non-HTTP)', () => {
        const userId = nextUserId();
        createUser(userId);
        try {
            const sub = sellerPlans.subscribeUser(userId, 'Professional');
            assert.strictEqual(sub.plan_tier, 'Professional');
            assert.strictEqual(loadSellerSub(userId).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
