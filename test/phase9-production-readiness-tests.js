/**
 * Phase 9 — Production & global launch readiness tests
 * Run: node test/phase9-production-readiness-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { db } = require('../db');
const { generateJWT } = require('../src/security');
const { classify, mask, getPlatformStatus } = require('../src/modules/launch/platform-status');
const platformStatusRoutes = require('../src/modules/launch/platform-status-routes');
const { PHASE9_PAGES } = require('../src/startup/phase9-admin-pages');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const root = path.join(__dirname, '..');

function nextUserId() {
    userSeq += 1;
    return 891000000 + (process.pid % 1000) * 10000 + userSeq;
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
    ).run(userId, `P9 ${RUN_ID}`, `p9_${RUN_ID}_${userId}@test.local`, role);
    createdUsers.push(userId);
}

function tokenFor(userId, role = 'user') {
    return generateJWT({
        id: userId,
        email: `p9_${RUN_ID}_${userId}@test.local`,
        role
    });
}

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use('/api', platformStatusRoutes);
    return app;
}

function requestApp(app, method, reqPath, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method,
                headers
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
            req.end();
        });
    });
}

function existsRel(rel) {
    return fs.existsSync(path.join(root, rel));
}

function cleanup() {
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 9 — Production readiness tests ===\n');
    const app = buildApp();
    const userId = nextUserId();
    const adminId = nextUserId();
    createUser(userId, 'user');
    createUser(adminId, 'admin');
    const adminAuth = { Authorization: `Bearer ${tokenFor(adminId, 'admin')}` };

    await test('classify missing empty secret', () => {
        assert.strictEqual(classify('', 'secret'), 'missing');
        assert.strictEqual(classify(null, 'secret'), 'missing');
    });

    await test('classify invalid placeholder', () => {
        assert.strictEqual(classify('changeme', 'secret'), 'invalid');
        assert.strictEqual(classify('xxx', 'secret'), 'invalid');
        assert.strictEqual(classify('short', 'secret'), 'invalid');
    });

    await test('classify configured token', () => {
        assert.strictEqual(classify('live_token_value_ok', 'secret'), 'configured');
        assert.strictEqual(classify('123456789012345', 'id'), 'configured');
    });

    await test('mask never returns full secret', () => {
        const masked = mask('super-secret-token-value');
        assert.ok(masked.includes('••••'));
        assert.ok(!masked.includes('secret-token'));
    });

    await test('platform status has meta and google', () => {
        const status = getPlatformStatus();
        assert.strictEqual(status.outbound_calls, false);
        assert.ok(status.providers.meta);
        assert.ok(status.providers.google);
        assert.ok(['configured', 'missing', 'invalid'].includes(status.providers.meta.status));
        assert.ok(['configured', 'missing', 'invalid'].includes(status.providers.google.status));
    });

    await test('admin status endpoint requires auth', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/integrations/status');
        assert.strictEqual(res.status, 401);
    });

    await test('non-admin status is forbidden', async () => {
        const res = await requestApp(app, 'GET', '/api/admin/integrations/status', {
            Authorization: `Bearer ${tokenFor(userId, 'user')}`
        });
        assert.strictEqual(res.status, 403);
    });

    await test('admin can load status credentials diagnostics', async () => {
        const status = await requestApp(app, 'GET', '/api/admin/integrations/status', adminAuth);
        assert.strictEqual(status.status, 200);
        assert.strictEqual(status.json.success, true);
        assert.strictEqual(status.json.outbound_calls, false);
        const creds = await requestApp(app, 'GET', '/api/admin/integrations/credentials', adminAuth);
        assert.strictEqual(creds.status, 200);
        assert.ok(creds.json.credentials.meta);
        const diag = await requestApp(app, 'GET', '/api/admin/integrations/diagnostics', adminAuth);
        assert.strictEqual(diag.status, 200);
        assert.ok(diag.json.diagnostics);
    });

    await test('phase 9 admin HTML pages exist', () => {
        for (const page of PHASE9_PAGES) {
            assert.ok(existsRel(page.file), 'missing ' + page.file);
        }
    });

    await test('phase 9 admin routes include integrations and health', () => {
        const paths = PHASE9_PAGES.flatMap((p) => p.paths);
        assert.ok(paths.includes('/admin/integrations'));
        assert.ok(paths.includes('/admin/integrations/credentials'));
        assert.ok(paths.includes('/admin/integrations/diagnostics'));
        assert.ok(paths.includes('/admin/health'));
        assert.ok(paths.includes('/admin/queue-health'));
        assert.ok(paths.includes('/admin/provider-health'));
        assert.ok(paths.includes('/admin/database-health'));
        assert.ok(paths.includes('/admin/search-health'));
    });

    await test('server.js mounts phase 9 routes without touching payments', () => {
        const src = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
        assert.ok(src.includes('platformStatusRoutes'));
        assert.ok(src.includes('registerPhase9AdminPages'));
        assert.ok(src.includes("app.use('/api', paymentRoutes)"));
    });

    await test('production infrastructure templates exist', () => {
        const files = [
            'deployment/templates/docker-compose.production.template.yml',
            'deployment/templates/Dockerfile.production.template',
            'deployment/templates/nginx.ssl.conf.template',
            'deployment/templates/ssl.letsencrypt.template.env',
            'deployment/templates/backup.sh.template',
            'deployment/templates/backup.cron.template',
            'deployment/templates/prometheus.yml.template',
            'deployment/templates/apple-app-site-association.template.json',
            'deployment/templates/assetlinks.json.template'
        ];
        for (const file of files) assert.ok(existsRel(file), 'missing ' + file);
    });

    await test('android deep link and splash files exist', () => {
        assert.ok(existsRel('mobile-app/android/app/src/main/AndroidManifest.xml'));
        const manifest = fs.readFileSync(path.join(root, 'mobile-app/android/app/src/main/AndroidManifest.xml'), 'utf8');
        assert.ok(manifest.includes('android:scheme="adnazo"'));
        assert.ok(manifest.includes('SplashTheme'));
        assert.ok(existsRel('mobile-app/android/app/src/main/res/drawable/splash_background.xml'));
        assert.ok(existsRel('mobile-app/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'));
    });

    await test('ios splash deep link and module name', () => {
        const plist = fs.readFileSync(path.join(root, 'mobile-app/ios/AdnazoScaffold/Info.plist'), 'utf8');
        assert.ok(plist.includes('<string>Adnazo</string>'));
        assert.ok(plist.includes('<string>adnazo</string>'));
        const delegate = fs.readFileSync(path.join(root, 'mobile-app/ios/AdnazoScaffold/AppDelegate.mm'), 'utf8');
        assert.ok(delegate.includes('self.moduleName = @"Adnazo"'));
        assert.ok(delegate.includes('RCTLinkingManager'));
        const splash = fs.readFileSync(path.join(root, 'mobile-app/ios/AdnazoScaffold/LaunchScreen.storyboard'), 'utf8');
        assert.ok(splash.includes('Adnazo'));
        assert.ok(!splash.includes('AdnazoScaffold'));
    });

    cleanup();
    console.log(`\nPassed: ${passed}  Failed: ${failed}`);
    process.exit(failed ? 1 : 0);
}

runSuite().catch((err) => {
    cleanup();
    console.error(err);
    process.exit(1);
});
