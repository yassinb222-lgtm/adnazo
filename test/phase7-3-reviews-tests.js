/**
 * Phase 7.3 — Reviews core tests
 * Run: node test/phase7-3-reviews-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const reviewsCoreRoutes = require('../src/modules/reviews/reviews-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdReviews = [];

function nextUserId() {
    userSeq += 1;
    return 873000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P73 ${RUN_ID}`, `p73_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function tokenFor(userId) {
    return generateJWT({
        id: userId,
        email: `p73_${RUN_ID}_${userId}@test.local`,
        role: 'user'
    });
}

function authHeader(userId) {
    return { Authorization: `Bearer ${tokenFor(userId)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', reviewsCoreRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const payload = body != null ? JSON.stringify(body) : null;
            const reqHeaders = { ...headers };
            if (payload) {
                reqHeaders['Content-Type'] = 'application/json';
                reqHeaders['Content-Length'] = Buffer.byteLength(payload);
            }
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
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
            req.on('error', (e) => { server.close(); reject(e); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function cleanup() {
    for (const id of createdReviews) {
        try { db.prepare('DELETE FROM reviews WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM reviews WHERE reviewer_id = ? OR seller_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.3 — Reviews Core Tests ===\n');
    const app = buildApp();
    const sellerId = nextUserId();
    const reviewerId = nextUserId();
    const reviewer2Id = nextUserId();
    createUser(sellerId);
    createUser(reviewerId);
    createUser(reviewer2Id);

    await test('unauthenticated create is blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/reviews', {}, {
            seller_id: sellerId,
            rating: 5,
            review_text: 'Excellent seller'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('valid review is created', async () => {
        const res = await requestApp(app, 'POST', '/api/reviews', authHeader(reviewerId), {
            seller_id: sellerId,
            rating: 5,
            review_text: 'Excellent seller',
            reviewer_id: sellerId
        });
        assert.strictEqual(res.status, 201);
        assert.ok(res.json.review);
        createdReviews.push(res.json.review.id);
        assert.strictEqual(Number(res.json.review.seller_id), sellerId);
        assert.strictEqual(Number(res.json.review.reviewer_id), reviewerId);
        assert.strictEqual(res.json.review.rating, 5);
        assert.notStrictEqual(Number(res.json.review.reviewer_id), sellerId);
    });

    await test('self-review is blocked', async () => {
        const res = await requestApp(app, 'POST', '/api/reviews', authHeader(sellerId), {
            seller_id: sellerId,
            rating: 5,
            review_text: 'I am great'
        });
        assert.strictEqual(res.status, 403);
    });

    await test('invalid rating is rejected', async () => {
        const zero = await requestApp(app, 'POST', '/api/reviews', authHeader(reviewerId), {
            seller_id: sellerId,
            rating: 0,
            review_text: 'bad rating'
        });
        const six = await requestApp(app, 'POST', '/api/reviews', authHeader(reviewerId), {
            seller_id: sellerId,
            rating: 6,
            review_text: 'bad rating'
        });
        const frac = await requestApp(app, 'POST', '/api/reviews', authHeader(reviewerId), {
            seller_id: sellerId,
            rating: 4.5,
            review_text: 'bad rating'
        });
        assert.strictEqual(zero.status, 400);
        assert.strictEqual(six.status, 400);
        assert.strictEqual(frac.status, 400);
    });

    await test('seller reviews are returned newest first', async () => {
        const second = await requestApp(app, 'POST', '/api/reviews', authHeader(reviewer2Id), {
            seller_id: sellerId,
            rating: 3,
            review_text: 'Average'
        });
        assert.strictEqual(second.status, 201);
        createdReviews.push(second.json.review.id);
        const res = await requestApp(app, 'GET', `/api/reviews/${sellerId}`);
        assert.strictEqual(res.status, 200);
        assert.ok(Array.isArray(res.json.reviews));
        assert.ok(res.json.reviews.length >= 2);
        assert.ok(res.json.reviews.every((r) => Number(r.seller_id) === sellerId));
        assert.strictEqual(res.json.reviews[0].review_text, 'Average');
    });

    await test('average rating is calculated correctly', async () => {
        const res = await requestApp(app, 'GET', `/api/reviews/${sellerId}`);
        assert.strictEqual(res.json.average_rating, 4);
    });

    await test('review count is calculated correctly', async () => {
        const res = await requestApp(app, 'GET', `/api/reviews/${sellerId}`);
        assert.strictEqual(res.json.review_count, 2);
    });

    await test('pagination works', async () => {
        const page1 = await requestApp(app, 'GET', `/api/reviews/${sellerId}?limit=1&offset=0`);
        const page2 = await requestApp(app, 'GET', `/api/reviews/${sellerId}?limit=1&offset=1`);
        assert.strictEqual(page1.status, 200);
        assert.strictEqual(page1.json.reviews.length, 1);
        assert.strictEqual(page1.json.limit, 1);
        assert.strictEqual(page1.json.review_count, 2);
        assert.strictEqual(page2.json.reviews.length, 1);
        assert.notStrictEqual(page1.json.reviews[0].id, page2.json.reviews[0].id);
    });

    cleanup();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
}

runSuite().catch((err) => {
    cleanup();
    console.error(err);
    process.exit(1);
});
