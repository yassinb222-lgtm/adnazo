/**
 * D2 Step 12 — Application security hardening tests
 *
 * Run: node test/d2-step12-application-security-tests.js
 */

const assert = require('assert');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { requireCurrentAdmin, isCurrentAdmin } = require('../src/middleware/require-current-admin');
const { chatFileFilter, verificationFileFilter } = require('../src/middleware/upload-allowlist');
const { assertSafeExternalUrl, assertSafeExternalUrlSync, isBlockedIp } = require('../src/security/ssrf-guard');
const { socketCanAccessConversation } = require('../src/chat/chat-socket');
const { registerSafeStatic } = require('../src/startup/safe-static');
const { applyProductionHardening } = require('../src/production');
const advertisingNetworkService = require('../advertising-network-service');

const adsRoutes = require('../src/modules/ads/ads-management-routes');
const moderationRoutes = require('../src/modules/moderation/moderation-routes');
const brandsRoutes = require('../src/modules/brands/brands-routes');
const productsRoutes = require('../src/modules/products/products-routes');
const crmRoutes = require('../src/modules/enterprise/enterprise-crm-routes');
const hrRoutes = require('../src/modules/enterprise/enterprise-hr-routes');
const supportRoutes = require('../src/modules/enterprise/enterprise-support-routes');
const communicationsRoutes = require('../src/modules/communications/communications-routes');
const verificationRoutes = require('../src/modules/verification/verification-document-routes');
const adminRoutes = require('../src/modules/admin/admin-routes');
const aiRoutes = require('../src/modules/ai/ai-routes');
const campaignCreateRoutes = require('../src/modules/advertising-network/advertising-network-create-routes');
const campaignActionRoutes = require('../src/modules/advertising-network/advertising-network-routes');
const mediaRoutes = require('../src/modules/media/media-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdBrands = [];
const createdProducts = [];
const createdAds = [];
const createdCampaigns = [];
const createdReports = [];
const createdConversations = [];
const probeFiles = [];

function nextUserId() {
    userSeq += 1;
    return 812000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `D2S12 ${RUN_ID}`, `d2s12_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `d2s12_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function authHeader(userId, role = 'user') {
    return { Authorization: `Bearer ${tokenFor(userId, role)}` };
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', adsRoutes);
    app.use('/api', moderationRoutes);
    app.use('/api', brandsRoutes);
    app.use('/api', productsRoutes);
    app.use('/api', crmRoutes);
    app.use('/api', hrRoutes);
    app.use('/api', supportRoutes);
    app.use('/api', communicationsRoutes);
    app.use('/api', verificationRoutes);
    app.use('/api', adminRoutes);
    app.use('/api', aiRoutes);
    app.use('/api', campaignCreateRoutes);
    app.use('/api', campaignActionRoutes);
    app.use('/api/media', mediaRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const isBuffer = Buffer.isBuffer(body);
            const payload = body == null ? null : (isBuffer ? body : JSON.stringify(body));
            const reqHeaders = { ...headers };
            if (payload && !reqHeaders['Content-Type'] && !isBuffer) {
                reqHeaders['Content-Type'] = 'application/json';
            }
            if (payload) {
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
                    resolve({ status: res.statusCode, body: data, json, headers: res.headers });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

function invokeFilter(filter, filename, mimetype) {
    return new Promise((resolve) => {
        filter({}, { originalname: filename, mimetype }, (err, ok) => {
            resolve({ err, ok: !!ok });
        });
    });
}

function multipartBody(filename, contentType, content) {
    const boundary = '----D2S12Boundary';
    const body = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n${content}\r\n--${boundary}--\r\n`
    );
    return { boundary, body };
}

function cleanup() {
    for (const id of createdReports) {
        try { db.prepare('DELETE FROM user_reports WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ad_versions WHERE ad_id = ?').run(id); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdCampaigns) {
        try { db.prepare('DELETE FROM campaigns WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdProducts) {
        try { db.prepare('DELETE FROM products WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdBrands) {
        try { db.prepare('DELETE FROM brands WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdConversations) {
        try { db.prepare('DELETE FROM conversations WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM ads WHERE advertiser_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM campaigns WHERE advertiser_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM brands WHERE owner_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM products WHERE owner_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM support_messages WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM support_tickets WHERE user_id = ?').run(userId); } catch (_) { /* ignore */ }
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
    for (const file of probeFiles) {
        try { fs.unlinkSync(file); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== D2 Step 12 — Application Security Hardening Tests ===\n');
    const app = buildApp();

    const ownerId = nextUserId();
    const otherId = nextUserId();
    const adminId = nextUserId();
    createUser(ownerId, 'user');
    createUser(otherId, 'user');
    createUser(adminId, 'admin');

    await test('V-11-1 unauthenticated POST /api/ads returns 401', async () => {
        const res = await requestApp(app, 'POST', '/api/ads', {}, {
            advertiser_id: adminId,
            title: 'Unauth ad',
            status: 'active'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('V-11-1 authenticated POST /api/ads ignores client advertiser_id and forces pending_review', async () => {
        const res = await requestApp(app, 'POST', '/api/ads', authHeader(ownerId), {
            advertiser_id: otherId,
            title: `D2S12 ad ${RUN_ID}`,
            description: 'hardening',
            status: 'active'
        });
        assert.ok(res.status < 500, `create failed: ${res.body}`);
        assert.ok(res.json, `expected json, got ${res.body}`);
        if (res.json && res.json.id) createdAds.push(res.json.id);
        assert.strictEqual(res.json.status, 'pending_review');
        assert.strictEqual(Number(res.json.advertiser_id), ownerId);
        assert.notStrictEqual(Number(res.json.advertiser_id), otherId);
    });

    await test('V-11-2 unauthenticated PATCH /api/reports/:id/status returns 401', async () => {
        const inserted = db.prepare(
            "INSERT INTO user_reports (user_id, ad_id, report_type, details, status) VALUES (?, ?, 'spam', 'x', 'open')"
        ).run(ownerId, 1);
        createdReports.push(inserted.lastInsertRowid);
        const res = await requestApp(app, 'PATCH', `/api/reports/${inserted.lastInsertRowid}/status`, {}, {
            status: 'resolved'
        });
        assert.strictEqual(res.status, 401);
    });

    await test('V-11-2 normal user PATCH /api/reports/:id/status returns 403', async () => {
        const inserted = db.prepare(
            "INSERT INTO user_reports (user_id, ad_id, report_type, details, status) VALUES (?, ?, 'spam', 'x', 'open')"
        ).run(ownerId, 1);
        createdReports.push(inserted.lastInsertRowid);
        const res = await requestApp(app, 'PATCH', `/api/reports/${inserted.lastInsertRowid}/status`, authHeader(ownerId), {
            status: 'resolved'
        });
        assert.strictEqual(res.status, 403);
    });

    await test('V-11-2 admin PATCH /api/reports/:id/status succeeds', async () => {
        const inserted = db.prepare(
            "INSERT INTO user_reports (user_id, ad_id, report_type, details, status) VALUES (?, ?, 'spam', 'x', 'open')"
        ).run(ownerId, 1);
        createdReports.push(inserted.lastInsertRowid);
        const res = await requestApp(app, 'PATCH', `/api/reports/${inserted.lastInsertRowid}/status`, authHeader(adminId, 'admin'), {
            status: 'resolved'
        });
        assert.strictEqual(res.status, 200);
        const row = db.prepare('SELECT status FROM user_reports WHERE id = ?').get(inserted.lastInsertRowid);
        assert.strictEqual(row.status, 'resolved');
    });

    await test('V-11-3 non-owner PUT/DELETE brand returns 403', async () => {
        const brand = db.prepare(
            'INSERT INTO brands (name, description, owner_id) VALUES (?, ?, ?)'
        ).run(`D2S12B-${RUN_ID}-${ownerId}`, 'owned', ownerId);
        createdBrands.push(brand.lastInsertRowid);
        const put = await requestApp(app, 'PUT', `/api/brands/${brand.lastInsertRowid}`, authHeader(otherId), {
            name: 'hijacked',
            description: 'nope'
        });
        assert.strictEqual(put.status, 403);
        const del = await requestApp(app, 'DELETE', `/api/brands/${brand.lastInsertRowid}`, authHeader(otherId));
        assert.strictEqual(del.status, 403);
    });

    await test('V-11-3 owner can update brand; admin can delete product of another user', async () => {
        const brand = db.prepare(
            'INSERT INTO brands (name, description, owner_id) VALUES (?, ?, ?)'
        ).run(`D2S12B2-${RUN_ID}-${ownerId}`, 'owned', ownerId);
        createdBrands.push(brand.lastInsertRowid);
        const put = await requestApp(app, 'PUT', `/api/brands/${brand.lastInsertRowid}`, authHeader(ownerId), {
            name: `D2S12B2-${RUN_ID}-upd`,
            description: 'ok'
        });
        assert.ok(put.status === 200, `owner put failed ${put.status} ${put.body}`);

        const product = db.prepare(
            'INSERT INTO products (name, description, owner_id) VALUES (?, ?, ?)'
        ).run(`D2S12P-${RUN_ID}`, 'p', ownerId);
        createdProducts.push(product.lastInsertRowid);
        const otherDel = await requestApp(app, 'DELETE', `/api/products/${product.lastInsertRowid}`, authHeader(otherId));
        assert.strictEqual(otherDel.status, 403);
        const adminDel = await requestApp(app, 'DELETE', `/api/products/${product.lastInsertRowid}`, authHeader(adminId, 'admin'));
        assert.ok(adminDel.status === 200, `admin delete failed ${adminDel.status} ${adminDel.body}`);
    });

    await test('V-11-4 regular user cannot list CRM or HR employees', async () => {
        const crm = await requestApp(app, 'GET', '/api/crm/customers', authHeader(ownerId));
        const hr = await requestApp(app, 'GET', '/api/hr/employees', authHeader(ownerId));
        assert.strictEqual(crm.status, 403);
        assert.strictEqual(hr.status, 403);
    });

    await test('V-11-4 support tickets are owner-scoped self-service, not admin-only', async () => {
        const subject = `D2S12-ticket-${RUN_ID}`;
        const created = await requestApp(app, 'POST', '/api/support/tickets', authHeader(ownerId), {
            subject,
            description: 'owner ticket'
        });
        assert.ok(created.status === 200 || created.status === 201, created.body);
        const ownerList = await requestApp(app, 'GET', '/api/support/tickets', authHeader(ownerId));
        assert.strictEqual(ownerList.status, 200, ownerList.body);
        const tickets = Array.isArray(ownerList.json) ? ownerList.json : [];
        assert.ok(tickets.every((row) => Number(row.user_id) === Number(ownerId)));
        assert.ok(tickets.some((row) => row.subject === subject));

        const otherList = await requestApp(app, 'GET', '/api/support/tickets', authHeader(otherId));
        assert.strictEqual(otherList.status, 200, otherList.body);
        const otherTickets = Array.isArray(otherList.json) ? otherList.json : [];
        assert.ok(otherTickets.every((row) => Number(row.user_id) === Number(otherId)));
        assert.ok(!otherTickets.some((row) => row.subject === subject));
    });

    await test('V-11-5 chat upload filter allows jpg/pdf and blocks html/js/svg/exe/php', async () => {
        const jpg = await invokeFilter(chatFileFilter, 'pic.jpg', 'image/jpeg');
        const pdf = await invokeFilter(chatFileFilter, 'doc.pdf', 'application/pdf');
        assert.strictEqual(jpg.ok, true);
        assert.strictEqual(pdf.ok, true);
        for (const [name, mime] of [
            ['x.html', 'text/html'],
            ['x.js', 'application/javascript'],
            ['x.svg', 'image/svg+xml'],
            ['x.exe', 'application/octet-stream'],
            ['x.php', 'application/x-php'],
            ['x.bat', 'application/x-bat'],
            ['x.sh', 'application/x-sh']
        ]) {
            const blocked = await invokeFilter(chatFileFilter, name, mime);
            assert.ok(blocked.err, `${name} should be blocked`);
        }
    });

    await test('V-11-5 HTTP chat upload rejects html', async () => {
        const { boundary, body } = multipartBody('payload.html', 'text/html', '<script>alert(1)</script>');
        const res = await requestApp(
            app,
            'POST',
            '/api/chat/upload',
            { ...authHeader(ownerId), 'Content-Type': `multipart/form-data; boundary=${boundary}` },
            body
        );
        assert.ok(res.status === 400, `expected 400, got ${res.status} ${res.body}`);
    });

    await test('V-11-6 verification filter allows jpg/png/pdf only, max MIME whitelist', async () => {
        const ok = await invokeFilter(verificationFileFilter, 'id.png', 'image/png');
        const gif = await invokeFilter(verificationFileFilter, 'id.gif', 'image/gif');
        const html = await invokeFilter(verificationFileFilter, 'id.html', 'text/html');
        assert.strictEqual(ok.ok, true);
        assert.ok(gif.err);
        assert.ok(html.err);
    });

    await test('V-11-7 SSRF guard rejects localhost, loopback, metadata, private, file, ftp', async () => {
        const blocked = [
            'http://localhost/secret',
            'http://127.0.0.1/secret',
            'http://0.0.0.0/secret',
            'http://[::1]/secret',
            'http://169.254.169.254/latest/meta-data/',
            'http://10.0.0.5/internal',
            'http://172.16.1.1/internal',
            'http://192.168.1.1/internal',
            'file:///etc/passwd',
            'ftp://example.com/x'
        ];
        for (const url of blocked) {
            assert.throws(() => assertSafeExternalUrlSync(url), /URL|http/i, url);
        }
        assert.strictEqual(isBlockedIp('127.0.0.1'), true);
        assert.strictEqual(isBlockedIp('10.1.2.3'), true);
        assert.strictEqual(isBlockedIp('8.8.8.8'), false);
        const parsed = assertSafeExternalUrlSync('https://example.com/feed.json');
        assert.strictEqual(parsed.protocol, 'https:');
        await assert.rejects(
            () => assertSafeExternalUrl('https://evil.example', {
                lookup: async () => [{ address: '127.0.0.1', family: 4 }]
            }),
            /not allowed/i
        );
    });

    await test('V-11-7 admin import API rejects loopback URL', async () => {
        const res = await requestApp(app, 'POST', '/api/admin/import/api', authHeader(adminId, 'admin'), {
            url: 'http://127.0.0.1/ads.json'
        });
        assert.notStrictEqual(res.status, 200);
        assert.ok(/not allowed|Invalid URL|http/i.test(res.body), res.body);
    });

    await test('V-11-8 socket typing/deliveryAck require room membership', async () => {
        const conv = db.prepare(
            'INSERT INTO conversations (user1_id, user2_id) VALUES (?, ?)'
        ).run(ownerId, adminId);
        createdConversations.push(conv.lastInsertRowid);
        const outsider = {
            userId: otherId,
            rooms: new Set([`conversation_${conv.lastInsertRowid}`])
        };
        const memberNotJoined = {
            userId: ownerId,
            rooms: new Set()
        };
        const memberJoined = {
            userId: ownerId,
            rooms: new Set([`conversation_${conv.lastInsertRowid}`])
        };
        assert.strictEqual(socketCanAccessConversation(outsider, conv.lastInsertRowid), false);
        assert.strictEqual(socketCanAccessConversation(memberNotJoined, conv.lastInsertRowid), false);
        assert.strictEqual(socketCanAccessConversation(memberJoined, conv.lastInsertRowid), true);
    });

    await test('V-11-9 unauthenticated AI moderate/fraud and report stats are rejected', async () => {
        const moderate = await requestApp(app, 'POST', '/api/ai/moderate-content', {}, { content_type: 'ad', content_id: 1 });
        const fraud = await requestApp(app, 'POST', '/api/ai/detect-fraud', {}, { entity_type: 'ad', entity_id: 1 });
        const stats = await requestApp(app, 'GET', '/api/reports/stats');
        assert.strictEqual(moderate.status, 401);
        assert.strictEqual(fraud.status, 401);
        assert.strictEqual(stats.status, 401);
        const userStats = await requestApp(app, 'GET', '/api/reports/stats', authHeader(ownerId));
        assert.strictEqual(userStats.status, 403);
    });

    await test('V-11-10 campaign update/delete require owner or admin', async () => {
        const created = advertisingNetworkService.createCampaign(ownerId, `D2S12C-${RUN_ID}`, 'cpc', 10, 1);
        const campaignId = created.lastInsertRowid;
        createdCampaigns.push(campaignId);
        const hijack = await requestApp(app, 'PUT', `/api/campaigns/${campaignId}`, authHeader(otherId), {
            name: 'stolen',
            campaign_type: 'cpc',
            budget: 99
        });
        assert.strictEqual(hijack.status, 403);
        const pause = await requestApp(app, 'POST', `/api/campaigns/${campaignId}/pause`, authHeader(otherId));
        assert.strictEqual(pause.status, 403);
        const ownerPause = await requestApp(app, 'POST', `/api/campaigns/${campaignId}/pause`, authHeader(ownerId));
        assert.ok(ownerPause.status === 200, `owner pause ${ownerPause.status} ${ownerPause.body}`);
        const otherDelete = await requestApp(app, 'DELETE', `/api/campaigns/${campaignId}`, authHeader(otherId));
        assert.strictEqual(otherDelete.status, 403);
        const adminDelete = await requestApp(app, 'DELETE', `/api/campaigns/${campaignId}`, authHeader(adminId, 'admin'));
        assert.ok(adminDelete.status === 200, `admin delete ${adminDelete.status} ${adminDelete.body}`);
    });

    await test('V-11-10 media delete rejects non-owner key', async () => {
        const res = await requestApp(
            app,
            'DELETE',
            `/api/media/delete/${encodeURIComponent(`ads/${otherId}/uuid/file.jpg`)}`,
            authHeader(ownerId)
        );
        assert.strictEqual(res.status, 403);
    });

    await test('V-11-11 GET /metrics requires current admin', async () => {
        const metricsApp = express();
        applyProductionHardening(metricsApp);
        const anon = await requestApp(metricsApp, 'GET', '/metrics');
        assert.strictEqual(anon.status, 401);
        const user = await requestApp(metricsApp, 'GET', '/metrics', authHeader(ownerId));
        assert.strictEqual(user.status, 403);
        const admin = await requestApp(metricsApp, 'GET', '/metrics', authHeader(adminId, 'admin'));
        assert.strictEqual(admin.status, 200);
        assert.ok(typeof admin.body === 'string');
    });

    await test('V-11-12 stale admin JWT is rejected when DB role is user', async () => {
        const staleId = nextUserId();
        createUser(staleId, 'user');
        const staleAdminJwt = tokenFor(staleId, 'admin');
        assert.strictEqual(isCurrentAdmin(staleId), false);
        const res = await requestApp(app, 'GET', '/api/hr/employees', {
            Authorization: `Bearer ${staleAdminJwt}`
        });
        assert.strictEqual(res.status, 403);
        const req = { user: { id: staleId, role: 'admin' } };
        const fakeRes = {
            statusCode: null,
            body: null,
            status(code) { this.statusCode = code; return this; },
            json(payload) { this.body = payload; return this; }
        };
        let nextCalled = false;
        requireCurrentAdmin(req, fakeRes, () => { nextCalled = true; });
        assert.strictEqual(nextCalled, false);
        assert.strictEqual(fakeRes.statusCode, 403);
    });

    await test('V-11-12 live admin JWT passes requireCurrentAdmin', async () => {
        const res = await requestApp(app, 'GET', '/api/hr/employees', authHeader(adminId, 'admin'));
        assert.ok(res.status === 200, `admin hr list ${res.status} ${res.body}`);
    });

    await test('uploads are served with Content-Disposition attachment', async () => {
        const uploadsDir = path.join(__dirname, '..', 'uploads', 'ads');
        fs.mkdirSync(uploadsDir, { recursive: true });
        const filename = `d2s12-probe-${RUN_ID}.txt`;
        const probe = path.join(uploadsDir, filename);
        fs.writeFileSync(probe, 'probe');
        probeFiles.push(probe);
        const staticApp = express();
        registerSafeStatic(staticApp, path.join(__dirname, '..'));
        const res = await requestApp(staticApp, 'GET', `/uploads/ads/${filename}`);
        assert.ok(res.status === 200, `static ${res.status}`);
        assert.ok(String(res.headers['content-disposition'] || '').includes('attachment'));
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
