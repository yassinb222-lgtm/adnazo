/**
 * D2 Step 9.9 — Billing route shadowing & legacy route cleanup tests
 *
 * Run: node test/d2-step9-9-route-consolidation-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_d2_step99_route_secret';

const { db } = require('../db');
const { reconcilePaymentSchema } = require('../src/payments/payment-schema-reconcile');
const { generateJWT } = require('../src/security');
const { ROUTE_REGISTRY, getCanonicalCheckout, getCanonicalRenewal } = require('../src/routes/billing-route-registry');

reconcilePaymentSchema();

const SERVER_SRC = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const BILLING_API_SRC = fs.readFileSync(path.join(__dirname, '../billing-api.js'), 'utf8');
const SUB_ROUTES_SRC = fs.readFileSync(path.join(__dirname, '../src/modules/subscription/subscription-routes.js'), 'utf8');
const SUB_HTML = fs.readFileSync(path.join(__dirname, '../subscription.html'), 'utf8');
const BILLING_DASH_SRC = fs.readFileSync(path.join(__dirname, '../billing-dashboard.html'), 'utf8');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;

function nextUserId() {
    userSeq += 1;
    return 897000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S99 ${RUN_ID}`, `d2s99_${RUN_ID}_${userId}@test.local`, role);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s99_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function cleanupUser(userId) {
    db.prepare('DELETE FROM payments WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM invoices WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subscriptions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
}

function getPaidPlan() {
    return db.prepare(
        `SELECT * FROM subscription_plans WHERE price > 0 AND (is_active IS NULL OR is_active = 1) LIMIT 1`
    ).get();
}

function loadSubscription(id) {
    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id);
}

function loadPayment(id) {
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

function walletBalance(userId) {
    const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    return row ? Number(row.balance) : 0;
}

function buildSubscriptionApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../src/modules/subscription/subscription-routes'));
    app.use('/api', require('../src/modules/payment/payment-routes'));
    return app;
}

function buildBillingApiApp() {
    const app = express();
    app.use(express.json());
    app.use(require('../billing-api'));
    return app;
}

function buildFinancialPlatformApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', require('../payment-financial-platform'));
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

function insertActivePaidSubscription(userId, planId, endDate) {
    return db.prepare(`
        INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew, created_at, updated_at)
        VALUES (?, ?, 'active', datetime('now'), ?, 1, datetime('now'), datetime('now'))
    `).run(userId, planId, endDate).lastInsertRowid;
}

async function run() {
    console.log('\n=== D2 Step 9.9 — Route Consolidation Tests ===\n');

    console.log('--- Section A — Route discovery ---');

    await test('TEST 1: Canonical checkout route exists', () => {
        const canonical = getCanonicalCheckout();
        assert.strictEqual(canonical.path, '/api/subscriptions/create');
        assert.match(SUB_ROUTES_SRC, /initiateCheckout/);
    });

    await test('TEST 2: Canonical renewal route exists', () => {
        const canonical = getCanonicalRenewal();
        assert.strictEqual(canonical.path, '/api/subscriptions/renew');
        assert.match(SUB_ROUTES_SRC, /initiateRenewal/);
    });

    await test('TEST 3: billing-api create alias delegates to initiateCheckout (shadowed in server.js)', () => {
        assert.match(BILLING_API_SRC, /router\.post\("\/api\/subscriptions\/create"/);
        assert.match(BILLING_API_SRC, /createSubscriptionCheckout/);
        assert.match(BILLING_API_SRC, /Shadowed when mounted after subscriptionRoutes/);
    });

    await test('TEST 4: Duplicate renewal alias billing/renew uses initiateRenewal', () => {
        assert.match(BILLING_API_SRC, /router\.post\("\/api\/billing\/renew"/);
        assert.match(BILLING_API_SRC, /initiateRenewal/);
    });

    await test('TEST 5: Legacy subscribe route returns 410', async () => {
        const userId = nextUserId();
        createUser(userId);
        const app = buildSubscriptionApp();
        try {
            const res = await requestApp(app, 'POST', '/api/subscribe', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: 1 });
            assert.strictEqual(res.status, 410);
            assert.strictEqual(res.json.code, 'LEGACY_SUBSCRIBE_DISABLED');
            assert.strictEqual(res.json.canonical, '/api/subscriptions/create');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 6: process-renewals remains 410', async () => {
        const app = buildFinancialPlatformApp();
        const res = await requestApp(app, 'POST', '/api/billing/process-renewals', {}, {});
        assert.strictEqual(res.status, 410);
        assert.strictEqual(res.json.error, 'LEGACY_RENEWAL_DISABLED');
    });

    await test('TEST 7: No legacy direct activation in billing-api create-checkout', () => {
        assert.doesNotMatch(BILLING_API_SRC, /create-checkout[\s\S]{0,400}payment_status = 'completed'/);
        assert.match(BILLING_API_SRC, /createSubscriptionCheckout/);
    });

    console.log('--- Section B — Authentication ---');

    await test('TEST 8: Financial route without JWT rejected', async () => {
        const plan = getPaidPlan();
        const app = buildSubscriptionApp();
        const res = await requestApp(app, 'POST', '/api/subscriptions/create', {}, { plan_id: plan.id });
        assert.strictEqual(res.status, 401);
    });

    await test('TEST 9: Authenticated user accepted for checkout', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const app = buildSubscriptionApp();
        try {
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id, payment_method: 'stripe' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 10: Client user_id cannot override identity on checkout', async () => {
        const userId = nextUserId();
        const other = nextUserId();
        createUser(userId);
        createUser(other);
        const plan = getPaidPlan();
        const app = buildSubscriptionApp();
        try {
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id, user_id: other });
            assert.strictEqual(res.status, 400);
            assert.match(res.json.message, /override user identity/i);
        } finally {
            cleanupUser(userId);
            cleanupUser(other);
        }
    });

    await test('TEST 11: Cross-user renewal rejected', async () => {
        const owner = nextUserId();
        const other = nextUserId();
        createUser(owner);
        createUser(other);
        const plan = getPaidPlan();
        try {
            insertActivePaidSubscription(owner, plan.id, db.prepare("SELECT datetime('now','+30 days') AS d").get().d);
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(other)}`
            }, { payment_method: 'stripe' });
            assert.strictEqual(res.status, 404);
        } finally {
            cleanupUser(owner);
            cleanupUser(other);
        }
    });

    await test('TEST 12: Admin endpoint requires admin role', async () => {
        const userId = nextUserId();
        createUser(userId, 'user');
        const app = buildBillingApiApp();
        try {
            const res = await requestApp(app, 'GET', '/api/billing/admin/stats', {
                Authorization: `Bearer ${tokenFor(userId, 'user')}`
            });
            assert.ok(res.status === 401 || res.status === 403);
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section C — Checkout ---');

    await test('TEST 13: Canonical checkout uses initiateCheckout (pending payment)', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const app = buildSubscriptionApp();
        try {
            const beforeWallet = walletBalance(userId);
            const res = await requestApp(app, 'POST', '/api/subscriptions/create', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.payment_status, 'pending');
            const subStatus = loadSubscription(res.json.subscription.id).status;
            assert.ok(['pending', 'incomplete'].includes(subStatus), `expected pending/incomplete got ${subStatus}`);
            assert.strictEqual(walletBalance(userId), beforeWallet);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 14: billing/create-checkout does not create parallel payment lifecycle', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const app = buildBillingApiApp();
        try {
            const res = await requestApp(app, 'POST', '/api/billing/create-checkout', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { plan_id: plan.id, payment_method: 'stripe' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(res.json.payment_status, 'pending');
            assert.strictEqual(
                db.prepare('SELECT COUNT(*) AS c FROM payments WHERE user_id = ? AND payment_status = ?')
                    .get(userId, 'completed').c,
                0
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 15: No client completion injection on create-checkout', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const app = buildBillingApiApp();
        try {
            const res = await requestApp(app, 'POST', '/api/billing/create-checkout', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {
                plan_id: plan.id,
                success: true,
                payment_status: 'completed',
                paid: true
            });
            assert.ok(res.status === 201 || res.status === 400);
            if (res.status === 201) {
                assert.notStrictEqual(loadPayment(res.json.payment.id).payment_status, 'completed');
            }
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section D — Renewal ---');

    await test('TEST 16: Canonical renewal uses initiateRenewal (pending)', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const endBefore = db.prepare("SELECT datetime('now','+5 days') AS d").get().d;
        try {
            const subId = insertActivePaidSubscription(userId, plan.id, endBefore);
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { payment_method: 'stripe' });
            assert.strictEqual(res.status, 201);
            assert.strictEqual(res.json.requires_payment, true);
            assert.strictEqual(loadSubscription(subId).end_date, endBefore);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 17: Legacy process-renewals does not extend end_date', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const endBefore = db.prepare("SELECT datetime('now','+10 days') AS d").get().d;
        try {
            const subId = insertActivePaidSubscription(userId, plan.id, endBefore);
            const app = buildFinancialPlatformApp();
            await requestApp(app, 'POST', '/api/billing/process-renewals', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {});
            assert.strictEqual(loadSubscription(subId).end_date, endBefore);
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 18: Pending renewal leaves subscription end_date unchanged', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        const endBefore = db.prepare("SELECT datetime('now','+14 days') AS d").get().d;
        try {
            const subId = insertActivePaidSubscription(userId, plan.id, endBefore);
            const app = buildSubscriptionApp();
            await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { payment_method: 'stripe' });
            assert.strictEqual(loadSubscription(subId).end_date, endBefore);
            assert.strictEqual(loadSubscription(subId).status, 'active');
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 19: Failed renewal attempt without active sub leaves DB unchanged', async () => {
        const userId = nextUserId();
        createUser(userId);
        const app = buildSubscriptionApp();
        try {
            const countBefore = db.prepare('SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?').get(userId).c;
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, {});
            assert.strictEqual(res.status, 404);
            assert.strictEqual(
                db.prepare('SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?').get(userId).c,
                countBefore
            );
        } finally {
            cleanupUser(userId);
        }
    });

    await test('TEST 20: Renewal creates pending payment only (not completed)', async () => {
        const userId = nextUserId();
        createUser(userId);
        const plan = getPaidPlan();
        try {
            insertActivePaidSubscription(userId, plan.id, db.prepare("SELECT datetime('now','+7 days') AS d").get().d);
            const app = buildSubscriptionApp();
            const res = await requestApp(app, 'POST', '/api/subscriptions/renew', {
                Authorization: `Bearer ${tokenFor(userId)}`
            }, { payment_method: 'stripe' });
            assert.strictEqual(res.json.payment_status, 'pending');
            assert.strictEqual(loadPayment(res.json.payment.id).payment_status, 'pending');
        } finally {
            cleanupUser(userId);
        }
    });

    console.log('--- Section E — Route shadowing ---');

    await test('TEST 21: subscription-routes wins for /api/subscriptions/create in server.js', () => {
        const subIdx = SERVER_SRC.indexOf("app.use('/api', subscriptionRoutes)");
        const billingIdx = SERVER_SRC.indexOf('app.use(billingApi)');
        assert.ok(subIdx > 0 && billingIdx > 0);
        assert.ok(subIdx < billingIdx);
    });

    await test('TEST 22: Shadowed billing-api cancel handler removed', () => {
        assert.doesNotMatch(BILLING_API_SRC, /router\.post\("\/api\/billing\/cancel"/);
        assert.match(BILLING_API_SRC, /shadowed by monetization-engine/);
    });

    await test('TEST 23: billing-api duplicate cannot bypass provider (no completed insert)', () => {
        assert.doesNotMatch(BILLING_API_SRC, /INSERT INTO payments[\s\S]{0,120}'completed'/);
        assert.doesNotMatch(BILLING_API_SRC, /UPDATE subscriptions SET status = 'active'[\s\S]{0,80}payment/);
    });

    await test('TEST 24: Route registration order documented in registry', () => {
        assert.ok(Array.isArray(ROUTE_REGISTRY.serverRegistrationOrder));
        assert.ok(ROUTE_REGISTRY.serverRegistrationOrder.some((line) => line.includes('subscriptionRoutes')));
        assert.ok(ROUTE_REGISTRY.checkout.shadowedRemoved.length >= 1);
    });

    console.log('--- Section F — Frontend ---');

    await test('TEST 25: No active frontend call to /api/subscribe', () => {
        assert.doesNotMatch(SUB_HTML, /fetch\([^)]*\/api\/subscribe/);
        assert.doesNotMatch(BILLING_DASH_SRC, /fetch\([^)]*\/api\/subscribe/);
    });

    await test('TEST 26: billing-dashboard uses canonical renewal path', () => {
        assert.match(BILLING_DASH_SRC, /\/api\/subscriptions\/renew/);
        assert.doesNotMatch(BILLING_DASH_SRC, /fetch\([^)]*\/api\/billing\/renew/);
    });

    await test('TEST 27: No frontend call to process-renewals', () => {
        const htmlFiles = ['subscription.html', 'billing-dashboard.html'];
        for (const file of htmlFiles) {
            const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
            assert.doesNotMatch(src, /process-renewals/);
        }
    });

    await test('TEST 28: billing-dashboard uses canonical cancel path', () => {
        assert.match(BILLING_DASH_SRC, /\/api\/subscriptions\/cancel/);
    });

    console.log('--- Section G — Regression ---');

    await test('TEST 29: D1 subscription-checkout remains intact', () => {
        const src = fs.readFileSync(path.join(__dirname, '../src/payments/subscription-checkout.js'), 'utf8');
        assert.match(src, /async function initiateCheckout/);
        assert.match(src, /async function confirmFromProvider/);
        assert.match(src, /async function initiateRenewal/);
    });

    await test('TEST 30: D2 Step 9.8 monetization refund service remains intact', () => {
        const src = fs.readFileSync(path.join(__dirname, '../src/payments/monetization-financial-service.js'), 'utf8');
        assert.match(src, /refundMonetizationPayment/);
        assert.match(src, /confirmBoostPurchase/);
    });

    await test('TEST 31: Step 9.1 enterprise refund path remains intact', () => {
        const src = fs.readFileSync(path.join(__dirname, '../enterprise-payment-service.js'), 'utf8');
        assert.match(src, /settleEnterpriseRefund/);
    });

    await test('TEST 32: commerce-platform-tests file contract intact', () => {
        const commercePath = path.join(__dirname, 'commerce-platform-tests.js');
        assert.ok(fs.existsSync(commercePath));
        const src = fs.readFileSync(commercePath, 'utf8');
        assert.match(src, /Commerce Platform Tests/);
    });

    console.log('\n=== D2 Step 9.9 Test Summary ===');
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
