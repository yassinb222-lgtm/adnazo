/**
 * Phase 16.4 — Tier 0 Critical Remediation Tests
 */
process.env.REDIS_DISABLED = 'true';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const express = require('express');
const http = require('http');

const { resolveDatabasePath } = require('../src/startup/resolve-database-path');
const { validateProductionEnv, isPlaceholder } = require('../src/startup/validate-production-env');
const { registerSafeStatic, BLOCKED_ROOT_NAMES } = require('../src/startup/safe-static');
const { checkRevoked, revokeToken, isTokenRevoked } = require('../src/middleware/security');

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        passed++;
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        console.error(`  ✗ ${name}: ${err.message}`);
    }
}

function testAsync(name, fn) {
    return fn().then(() => {
        passed++;
        console.log(`  ✓ ${name}`);
    }).catch((err) => {
        failed++;
        console.error(`  ✗ ${name}: ${err.message}`);
    });
}

function mockReqRes(method, url, headers = {}) {
    const req = { method, url, path: url.split('?')[0], headers, connection: { remoteAddress: '127.0.0.1' } };
    let statusCode = 200;
    let body = null;
    let headersSent = false;
    const res = {
        statusCode: 200,
        status(code) {
            statusCode = code;
            res.statusCode = code;
            return res;
        },
        json(data) {
            body = data;
            headersSent = true;
            return res;
        },
        end() {
            headersSent = true;
            return res;
        },
        sendFile() {
            headersSent = true;
            return res;
        },
        get headersSent() { return headersSent; }
    };
    return { req, res, get status() { return statusCode; }, get body() { return body; } };
}

function runMiddleware(mw, req, res) {
    return new Promise((resolve, reject) => {
        const next = (err) => (err ? reject(err) : resolve());
        try {
            const result = mw(req, res, next);
            if (result && typeof result.then === 'function') {
                result.then(() => resolve()).catch(reject);
            } else if (res.statusCode !== 200 || res.headersSent) {
                resolve();
            }
        } catch (e) {
            reject(e);
        }
    });
}

function requestApp(app, method, url, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: url,
                method,
                headers
            }, (res) => {
                let data = '';
                res.on('data', (c) => { data += c; });
                res.on('end', () => {
                    server.close();
                    resolve({ status: res.statusCode, body: data });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            req.end();
        });
    });
}

(async () => {
    console.log('\n=== Tier 0 Remediation Tests ===\n');

    console.log('DATABASE_PATH');
    test('resolveDatabasePath uses DATABASE_PATH when set', () => {
        const target = path.join(__dirname, 'tmp-tier0-db', 'custom.db');
        const resolved = resolveDatabasePath(path.join(__dirname, '..'), { DATABASE_PATH: target });
        assert.strictEqual(resolved, path.resolve(target));
    });

    test('resolveDatabasePath creates parent directory', () => {
        const tmp = path.join(__dirname, 'tmp-tier0-nested', 'data', 'adsmarket.db');
        const parent = path.dirname(tmp);
        if (fs.existsSync(path.join(__dirname, 'tmp-tier0-nested'))) {
            fs.rmSync(path.join(__dirname, 'tmp-tier0-nested'), { recursive: true, force: true });
        }
        resolveDatabasePath(path.join(__dirname, '..'), { DATABASE_PATH: tmp });
        assert.ok(fs.existsSync(parent));
        fs.rmSync(path.join(__dirname, 'tmp-tier0-nested'), { recursive: true, force: true });
    });

    test('db.js exports dbPath', () => {
        const dbModule = require('../db');
        assert.ok(dbModule.dbPath);
        assert.ok(String(dbModule.dbPath).endsWith('.db'));
    });

    console.log('\nProduction secrets validation');
    test('isPlaceholder detects REPLACE tokens', () => {
        assert.strictEqual(isPlaceholder('REPLACE_WITH_SECRET'), true);
        assert.strictEqual(isPlaceholder(''), true);
        assert.strictEqual(isPlaceholder('a-real-secret-value-that-is-long-enough'), false);
    });

    test('validateProductionEnv fails on placeholder JWT in production', () => {
        const r = validateProductionEnv({
            env: { NODE_ENV: 'production', JWT_SECRET: 'REPLACE_ME', ALLOWED_ORIGINS: 'https://adnazo.com' },
            strict: true
        });
        assert.strictEqual(r.ok, false);
    });

    test('validateProductionEnv passes with valid secrets', () => {
        const r = validateProductionEnv({
            env: {
                NODE_ENV: 'production',
                JWT_SECRET: 'x'.repeat(40),
                ALLOWED_ORIGINS: 'https://adnazo.com',
                STRIPE_SECRET_KEY: 'sk_test_' + 'x'.repeat(24),
                STRIPE_WEBHOOK_SECRET: 'whsec_' + 'x'.repeat(24),
                BACKUP_ENCRYPTION_KEY: 'a1'.repeat(32),
                BACKUP_S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
                BACKUP_S3_BUCKET: 'adnazo-backups',
                BACKUP_S3_ACCESS_KEY_ID: 'backup-access-key-id',
                BACKUP_S3_SECRET_ACCESS_KEY: 'backup-secret-access-key'
            },
            strict: true
        });
        assert.strictEqual(r.ok, true);
    });

    test('.env.production has no REPLACE_ placeholders', () => {
        const envProd = fs.readFileSync(path.join(__dirname, '..', '.env.production'), 'utf8');
        assert.ok(!/REPLACE/i.test(envProd));
    });

    console.log('\nToken revocation middleware');
    await testAsync('revokeToken marks token as revoked', async () => {
        await revokeToken('test-token-tier0');
        assert.strictEqual(await isTokenRevoked('test-token-tier0'), true);
    });

    await testAsync('checkRevoked returns 401 for revoked bearer token', async () => {
        const token = `revoked-tier0-${Date.now()}`;
        await revokeToken(token);
        assert.strictEqual(await isTokenRevoked(token), true);
        const req = { headers: { authorization: `Bearer ${token}` } };
        let code = 0;
        let nextCalled = false;
        await new Promise((resolve) => {
            checkRevoked(req, {
                status(c) { code = c; return this; },
                json() { resolve(); return this; }
            }, () => { nextCalled = true; resolve(); });
        });
        assert.strictEqual(code, 401);
        assert.strictEqual(nextCalled, false);
    });

    await testAsync('checkRevoked allows non-revoked bearer token', async () => {
        const { req, res, status } = mockReqRes('GET', '/api/protected', {
            authorization: 'Bearer valid-token-tier0'
        });
        let called = false;
        await new Promise((resolve) => {
            checkRevoked(req, res, () => { called = true; resolve(); });
        });
        assert.strictEqual(called, true);
        assert.strictEqual(status, 200);
    });

    console.log('\nStatic serving security');
    await testAsync('safe static blocks server.js', async () => {
        const app = express();
        registerSafeStatic(app, path.join(__dirname, '..'));
        const res = await requestApp(app, 'GET', '/server.js');
        assert.ok(res.status === 404 || res.status === 403);
    });

    await testAsync('safe static blocks .env path', async () => {
        const app = express();
        registerSafeStatic(app, path.join(__dirname, '..'));
        const res = await requestApp(app, 'GET', '/.env');
        assert.strictEqual(res.status, 404);
    });

    await testAsync('safe static allows public/css/launch.css', async () => {
        const app = express();
        registerSafeStatic(app, path.join(__dirname, '..'));
        const res = await requestApp(app, 'GET', '/public/css/launch.css');
        assert.strictEqual(res.status, 200);
    });

    await testAsync('safe static allows login.html at root', async () => {
        const app = express();
        registerSafeStatic(app, path.join(__dirname, '..'));
        const res = await requestApp(app, 'GET', '/login.html');
        assert.strictEqual(res.status, 200);
    });

    test('BLOCKED_ROOT_NAMES includes sensitive files', () => {
        assert.ok(BLOCKED_ROOT_NAMES.has('server.js'));
        assert.ok(BLOCKED_ROOT_NAMES.has('.env'));
    });

    console.log('\nMock API production gate');
    test('server.js gates mock-api-routes behind non-production', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
        assert.ok(src.includes("if (process.env.NODE_ENV !== 'production')"));
        assert.ok(src.includes("app.use('/api', mockApiRoutes)"));
    });

    console.log('\nMiddleware ordering');
    test('checkRevoked registered before modular API routes', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
        const revokedIdx = src.indexOf('app.use(checkRevoked)');
        const apiIdx = src.indexOf("app.use('/api', healthRoutes)");
        assert.ok(revokedIdx > 0 && apiIdx > revokedIdx);
    });

    console.log('\nMobile AppNavigator imports');
    test('AppNavigator uses correct relative imports', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'mobile-app', 'src', 'navigation', 'AppNavigator.tsx'),
            'utf8'
        );
        assert.ok(src.includes("from '../types'"));
        assert.ok(src.includes("from './AuthStack'"));
        assert.ok(!src.includes("from './navigation/AuthStack'"));
    });

    console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
    process.exit(failed > 0 ? 1 : 0);
})();
