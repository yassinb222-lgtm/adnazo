/**
 * Phase 7.14 — Business profile tests
 * Run: node test/phase7-14-business-profile-tests.js
 */
const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const profileRoutes = require('../src/modules/advertisers/profile-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let seq = 0;
const createdUsers = [];
const createdAds = [];
const createdReviews = [];
const createdAdvertisers = [];

function nextId() {
    seq += 1;
    return 884000000 + (process.pid % 1000) * 10000 + seq;
}

function test(name, fn) {
    return Promise.resolve().then(fn).then(() => {
        passed += 1;
        console.log(`  ✓ ${name}`);
    }).catch((err) => {
        failed += 1;
        console.log(`  ✗ ${name}: ${err.message}`);
    });
}

function createUser(id, extra = {}) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role, created_at)
         VALUES (?, ?, ?, 'test-hash', 'user', ?)`
    ).run(id, extra.name || `P714 ${RUN_ID}`, `p714_${RUN_ID}_${id}@test.local`, extra.created_at || '2024-06-01 00:00:00');
    createdUsers.push(id);
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', profileRoutes);
    return app;
}

function requestApp(app, path) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({ hostname: '127.0.0.1', port, path, method: 'GET' }, (res) => {
                let data = '';
                res.on('data', (c) => { data += c; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* ignore */ }
                    resolve({ status: res.statusCode, body: data, json });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            req.end();
        });
    });
}

function cleanup() {
    for (const id of createdReviews) {
        try { db.prepare('DELETE FROM reviews WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAdvertisers) {
        try { db.prepare('DELETE FROM advertisers WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM reviews WHERE seller_id = ? OR reviewer_id = ?').run(id, id); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.14 — Business Profile Tests ===\n');
    const app = buildApp();
    const sellerId = nextId();
    const reviewerId = nextId();
    const visibleId = nextId();
    createUser(sellerId, { name: `Seller ${RUN_ID}` });
    createUser(reviewerId);
    createUser(visibleId, { name: `Visible ${RUN_ID}` });

    const ad = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived) VALUES (?, ?, 'active', 0)`
    ).run(sellerId, `P714 ${RUN_ID}`);
    createdAds.push(ad.lastInsertRowid);
    const review = db.prepare(
        `INSERT INTO reviews (seller_id, reviewer_id, rating, review_text) VALUES (?, ?, 5, 'great')`
    ).run(sellerId, reviewerId);
    createdReviews.push(review.lastInsertRowid);

    await test('public profile returns required fields', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.json.advertiser);
        assert.strictEqual(res.json.advertiser.id, sellerId);
        assert.ok(typeof res.json.trust_score === 'number');
        assert.ok(Array.isArray(res.json.badges));
        assert.ok(typeof res.json.rating === 'number');
        assert.ok(typeof res.json.review_count === 'number');
        assert.ok(typeof res.json.active_ads_count === 'number');
        assert.ok('member_since' in res.json);
    });

    await test('missing advertiser returns 404', async () => {
        const res = await requestApp(app, '/api/advertisers/999999991/profile');
        assert.strictEqual(res.status, 404);
    });

    await test('email is never exposed', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.strictEqual(res.json.advertiser.email, undefined);
        assert.ok(!JSON.stringify(res.json).includes(`p714_${RUN_ID}_${sellerId}@test.local`));
    });

    await test('phone hidden by default', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.strictEqual(res.json.advertiser.phone, undefined);
    });

    await test('phone shown when visibility enabled', async () => {
        const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
        if (!cols.includes('phone')) db.exec('ALTER TABLE users ADD COLUMN phone TEXT');
        if (!cols.includes('phone_visible')) db.exec('ALTER TABLE users ADD COLUMN phone_visible INTEGER DEFAULT 0');
        db.prepare('UPDATE users SET phone = ?, phone_visible = 1 WHERE id = ?').run('0611111111', visibleId);
        const res = await requestApp(app, `/api/advertisers/${visibleId}/profile`);
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.advertiser.phone, '0611111111');
    });

    await test('trust score and badges present', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.ok(res.json.trust_score >= 0 && res.json.trust_score <= 100);
        assert.ok(res.json.badges.length >= 1);
    });

    await test('reviews summary is public', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.ok(res.json.review_count >= 1);
        assert.ok(res.json.rating >= 5);
    });

    await test('active ads summary is public', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        assert.ok(res.json.active_ads_count >= 1);
    });

    await test('no password or private fields', async () => {
        const res = await requestApp(app, `/api/advertisers/${sellerId}/profile`);
        const blob = JSON.stringify(res.json);
        assert.ok(!blob.includes('password'));
        assert.ok(!blob.includes('test-hash'));
        assert.ok(!('role' in res.json.advertiser));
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
