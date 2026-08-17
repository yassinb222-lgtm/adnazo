/**
 * Phase 7.11 — Trust & moderation tests
 * Run: node test/phase7-11-trust-moderation-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { calculateTrustScore, badgeForScore } = require('../src/modules/moderation/trust-moderation-core');
const trustModerationCoreRoutes = require('../src/modules/moderation/trust-moderation-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];
const createdConversations = [];
const createdMessages = [];
const createdReports = [];
const createdWarnings = [];
const createdReviews = [];

function nextUserId() {
    userSeq += 1;
    return 881000000 + (process.pid % 1000) * 10000 + userSeq;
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

function createUser(userId, role = 'user', createdAt) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role, created_at)
         VALUES (?, ?, ?, 'test-hash', ?, ?)`
    ).run(
        userId,
        `P711 ${RUN_ID}`,
        `p711_${RUN_ID}_${userId}@test.local`,
        role,
        createdAt || new Date().toISOString()
    );
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p711_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function insertAd(advertiserId, title, status = 'active') {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, status, is_archived)
         VALUES (?, ?, ?, 0)`
    ).run(advertiserId, title, status);
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function insertMessage(senderId, receiverId, text) {
    const conv = db.prepare(
        'INSERT INTO conversations (user1_id, user2_id) VALUES (?, ?)'
    ).run(Math.min(senderId, receiverId), Math.max(senderId, receiverId));
    createdConversations.push(conv.lastInsertRowid);
    const msg = db.prepare(
        `INSERT INTO messages (conversation_id, sender_id, receiver_id, message)
         VALUES (?, ?, ?, ?)`
    ).run(conv.lastInsertRowid, senderId, receiverId, text);
    createdMessages.push(msg.lastInsertRowid);
    return { conversationId: conv.lastInsertRowid, messageId: msg.lastInsertRowid };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', trustModerationCoreRoutes);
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
    for (const id of createdReports) {
        try { db.prepare('DELETE FROM moderation_reports WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdWarnings) {
        try { db.prepare('DELETE FROM user_warnings WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdReviews) {
        try { db.prepare('DELETE FROM reviews WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdMessages) {
        try { db.prepare('DELETE FROM messages WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdConversations) {
        try { db.prepare('DELETE FROM conversations WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM moderation_reports WHERE reporter_id = ? OR (target_type = ? AND target_id = ?)').run(userId, 'user', userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM user_warnings WHERE user_id = ? OR admin_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM verification_requests WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM reviews WHERE seller_id = ? OR reviewer_id = ?').run(userId, userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.11 — Trust & Moderation Tests ===\n');
    const app = buildApp();
    const reporterId = nextUserId();
    const sellerId = nextUserId();
    const otherId = nextUserId();
    const adminId = nextUserId();
    const trustedId = nextUserId();
    createUser(reporterId);
    createUser(sellerId);
    createUser(otherId);
    createUser(adminId, 'admin');
    createUser(trustedId, 'user', '2024-01-01 00:00:00');

    const adId = insertAd(sellerId, `P711 ad ${RUN_ID}`);
    const ownAdId = insertAd(reporterId, `P711 own ${RUN_ID}`);
    const { messageId } = insertMessage(sellerId, reporterId, `hello ${RUN_ID}`);

    await test('report ad', async () => {
        const res = await requestApp(app, 'POST', '/api/reports/ad', authHeader(reporterId), {
            ad_id: adId,
            reason: 'spam',
            details: 'looks like spam'
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.ok(res.json.id);
        assert.strictEqual(res.json.status, 'open');
        createdReports.push(res.json.id);
        const row = db.prepare('SELECT * FROM moderation_reports WHERE id = ?').get(res.json.id);
        assert.strictEqual(row.target_type, 'ad');
        assert.strictEqual(Number(row.target_id), adId);
        assert.strictEqual(row.reason, 'spam');
    });

    await test('report user', async () => {
        const res = await requestApp(app, 'POST', '/api/reports/user', authHeader(reporterId), {
            user_id: sellerId,
            reason: 'fraud',
            details: 'suspicious'
        });
        assert.strictEqual(res.status, 201, res.body);
        createdReports.push(res.json.id);
        const row = db.prepare('SELECT * FROM moderation_reports WHERE id = ?').get(res.json.id);
        assert.strictEqual(row.target_type, 'user');
        assert.strictEqual(Number(row.target_id), sellerId);
    });

    await test('report message', async () => {
        const res = await requestApp(app, 'POST', '/api/reports/message', authHeader(reporterId), {
            message_id: messageId,
            reason: 'prohibited_content',
            details: 'bad message'
        });
        assert.strictEqual(res.status, 201, res.body);
        createdReports.push(res.json.id);
        const row = db.prepare('SELECT * FROM moderation_reports WHERE id = ?').get(res.json.id);
        assert.strictEqual(row.target_type, 'message');
        assert.strictEqual(Number(row.target_id), messageId);
    });

    await test('admin queue access', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/reports?status=open', authHeader(adminId, 'admin'));
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(Array.isArray(res.json.items));
        assert.ok(res.json.items.some((item) => item.target_type === 'ad'));
        const userRes = await requestApp(app, 'GET', '/api/admin/reports', authHeader(reporterId));
        assert.strictEqual(userRes.status, 403);
    });

    await test('admin status update', async () => {
        const reportId = createdReports[0];
        const res = await requestApp(app, 'PATCH', `/api/admin/reports/${reportId}`, authHeader(adminId, 'admin'), {
            status: 'reviewing',
            resolution_note: 'looking into it'
        });
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.status, 'reviewing');
        const row = db.prepare('SELECT status, resolution_note FROM moderation_reports WHERE id = ?').get(reportId);
        assert.strictEqual(row.status, 'reviewing');
        assert.strictEqual(row.resolution_note, 'looking into it');
        const rejected = await requestApp(app, 'PATCH', `/api/admin/reports/${reportId}`, authHeader(adminId, 'admin'), {
            status: 'rejected',
            resolution_note: 'not spam'
        });
        assert.strictEqual(rejected.json.status, 'rejected');
    });

    await test('warning creation', async () => {
        const res = await requestApp(app, 'POST', `/api/admin/users/${sellerId}/warn`, authHeader(adminId, 'admin'), {
            reason: 'Please follow listing rules'
        });
        assert.strictEqual(res.status, 201, res.body);
        assert.strictEqual(Number(res.json.user_id), sellerId);
        assert.strictEqual(Number(res.json.admin_id), adminId);
        createdWarnings.push(res.json.id);
        const row = db.prepare('SELECT * FROM user_warnings WHERE id = ?').get(res.json.id);
        assert.ok(row);
    });

    await test('trust score calculation', async () => {
        try {
            db.prepare(
                `INSERT INTO verification_requests (user_id, verification_type, status)
                 VALUES (?, 'seller', 'approved')`
            ).run(trustedId);
        } catch (_) { /* ignore */ }
        const sold = insertAd(trustedId, `P711 sold ${RUN_ID}`, 'sold');
        insertAd(trustedId, `P711 sold2 ${RUN_ID}`, 'sold');
        insertAd(trustedId, `P711 sold3 ${RUN_ID}`, 'sold');
        insertAd(trustedId, `P711 sold4 ${RUN_ID}`, 'sold');
        insertAd(trustedId, `P711 sold5 ${RUN_ID}`, 'sold');
        const review = db.prepare(
            `INSERT INTO reviews (seller_id, reviewer_id, rating, review_text)
             VALUES (?, ?, 5, 'great')`
        ).run(trustedId, reporterId);
        createdReviews.push(review.lastInsertRowid);
        for (let i = 0; i < 9; i += 1) {
            const extra = db.prepare(
                `INSERT INTO reviews (seller_id, reviewer_id, rating, review_text)
                 VALUES (?, ?, 5, 'great')`
            ).run(trustedId, reporterId);
            createdReviews.push(extra.lastInsertRowid);
        }

        const fresh = calculateTrustScore(reporterId);
        assert.ok(fresh);
        assert.strictEqual(fresh.trust_score, 30);
        assert.strictEqual(fresh.breakdown.base, 30);

        const trusted = calculateTrustScore(trustedId);
        assert.ok(trusted.trust_score >= 70);
        assert.ok(trusted.trust_score <= 100);
        assert.ok(trusted.breakdown.account_age >= 15);
        assert.ok(trusted.breakdown.verified >= 15);
        assert.ok(trusted.breakdown.reviews >= 10);
        assert.ok(trusted.breakdown.completed_ads >= 15);
        void sold;
    });

    await test('badge assignment', async () => {
        assert.strictEqual(badgeForScore(10), 'New Seller');
        assert.strictEqual(badgeForScore(40), 'Verified Seller');
        assert.strictEqual(badgeForScore(70), 'Trusted Seller');
        assert.strictEqual(badgeForScore(90), 'Top Seller');
        const res = await requestApp(app, 'GET', `/api/users/${reporterId}/trust-score`);
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.badge, 'New Seller');
        const trusted = await requestApp(app, 'GET', `/api/users/${trustedId}/trust-score`);
        assert.ok(['Trusted Seller', 'Top Seller'].includes(trusted.json.badge), trusted.body);
    });

    await test('unauthorized access blocked', async () => {
        const unauthReport = await requestApp(app, 'POST', '/api/reports/ad', {}, {
            ad_id: adId,
            reason: 'spam'
        });
        assert.strictEqual(unauthReport.status, 401);
        const unauthAdmin = await requestApp(app, 'GET', '/api/admin/reports');
        assert.strictEqual(unauthAdmin.status, 401);
        const userPatch = await requestApp(app, 'PATCH', `/api/admin/reports/${createdReports[0]}`, authHeader(reporterId), {
            status: 'resolved'
        });
        assert.strictEqual(userPatch.status, 403);
        const userWarn = await requestApp(app, 'POST', `/api/admin/users/${sellerId}/warn`, authHeader(reporterId), {
            reason: 'nope'
        });
        assert.strictEqual(userWarn.status, 403);
    });

    await test('ownership validation', async () => {
        const ownAd = await requestApp(app, 'POST', '/api/reports/ad', authHeader(reporterId), {
            ad_id: ownAdId,
            reason: 'spam',
            details: 'mine'
        });
        assert.strictEqual(ownAd.status, 403, ownAd.body);
        const self = await requestApp(app, 'POST', '/api/reports/user', authHeader(reporterId), {
            user_id: reporterId,
            reason: 'other'
        });
        assert.strictEqual(self.status, 403);
        const outsiderMsg = await requestApp(app, 'POST', '/api/reports/message', authHeader(otherId), {
            message_id: messageId,
            reason: 'spam'
        });
        assert.strictEqual(outsiderMsg.status, 403);
        const invalidReason = await requestApp(app, 'POST', '/api/reports/ad', authHeader(reporterId), {
            ad_id: adId,
            reason: 'not-a-reason'
        });
        assert.strictEqual(invalidReason.status, 400);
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
