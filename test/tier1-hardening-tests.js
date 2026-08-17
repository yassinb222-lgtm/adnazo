/**
 * Phase 16.5 — Tier 1 Hardening Tests
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { getSocketCorsOptions, parseAllowedOrigins } = require('../src/startup/socket-cors');
const { validateStorageConfig } = require('../src/startup/validate-storage-config');
const { applyRouteRateLimits, authRateLimit, paymentRateLimit } = require('../src/middleware/route-rate-limits');
const { revokeToken, isTokenRevoked, getRevocationStoreStatus } = require('../src/middleware/security');

process.env.REDIS_DISABLED = 'true';

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        const result = fn();
        if (result && typeof result.then === 'function') {
            return result.then(() => {
                passed++;
                console.log(`  ✓ ${name}`);
            }).catch((err) => {
                failed++;
                console.error(`  ✗ ${name}: ${err.message}`);
            });
        }
        passed++;
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        console.error(`  ✗ ${name}: ${err.message}`);
    }
}

async function run() {
    console.log('\nPhase 16.5 — Tier 1 Hardening Tests\n');

    test('parseAllowedOrigins splits comma-separated list', () => {
        const origins = parseAllowedOrigins({ ALLOWED_ORIGINS: 'https://a.com, https://b.com' });
        assert.deepStrictEqual(origins, ['https://a.com', 'https://b.com']);
    });

    test('getSocketCorsOptions never uses wildcard in production', () => {
        const opts = getSocketCorsOptions({
            NODE_ENV: 'production',
            ALLOWED_ORIGINS: 'https://adnazo.com'
        });
        assert.ok(Array.isArray(opts.origin));
        assert.strictEqual(opts.origin.includes('*'), false);
        assert.strictEqual(opts.credentials, true);
    });

    test('server.js uses getSocketCorsOptions instead of origin "*"', () => {
        const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
        assert.ok(src.includes('getSocketCorsOptions'));
        assert.ok(!src.includes('origin: "*"'));
    });

    test('server.js applies route rate limits before API routes', () => {
        const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
        const rateIdx = src.indexOf('applyRouteRateLimits(app)');
        const apiIdx = src.indexOf("app.use('/api', healthRoutes)");
        assert.ok(rateIdx > 0 && apiIdx > rateIdx);
    });

    test('docker-compose.production.yml includes nginx service', () => {
        const compose = fs.readFileSync(path.join(__dirname, '../docker-compose.production.yml'), 'utf8');
        assert.ok(compose.includes('\n  nginx:'));
        assert.ok(compose.includes('production.conf'));
    });

    test('nginx production.conf proxies to app upstream', () => {
        const conf = fs.readFileSync(path.join(__dirname, '../nginx/conf.d/production.conf'), 'utf8');
        assert.ok(conf.includes('upstream adnazo_app'));
        assert.ok(conf.includes('gzip on'));
        assert.ok(conf.includes('/socket.io/'));
    });

    test('validateStorageConfig requires R2 vars when STORAGE_PROVIDER=r2', () => {
        const result = validateStorageConfig({
            STORAGE_PROVIDER: 'r2',
            R2_ACCOUNT_ID: 'REPLACE_ME',
            R2_ACCESS_KEY_ID: 'REPLACE_ME',
            R2_SECRET_ACCESS_KEY: 'REPLACE_ME',
            R2_BUCKET_NAME: 'REPLACE_ME'
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.length >= 4);
    });

    test('validateStorageConfig passes with valid R2 config', () => {
        const result = validateStorageConfig({
            STORAGE_PROVIDER: 'r2',
            R2_ACCOUNT_ID: 'acct123',
            R2_ACCESS_KEY_ID: 'key123',
            R2_SECRET_ACCESS_KEY: 'secret123',
            R2_BUCKET_NAME: 'adnazo-media',
            R2_PUBLIC_URL: 'https://cdn.adnazo.com'
        });
        assert.strictEqual(result.ok, true);
        assert.strictEqual(result.configured, true);
    });

    test('route rate limiters are exported', () => {
        assert.strictEqual(typeof authRateLimit, 'function');
        assert.strictEqual(typeof paymentRateLimit, 'function');
        assert.strictEqual(typeof applyRouteRateLimits, 'function');
    });

    await test('token revocation store uses memory fallback when Redis disabled', async () => {
        await revokeToken('tier1-revoke-test-token');
        assert.strictEqual(await isTokenRevoked('tier1-revoke-test-token'), true);
        const status = getRevocationStoreStatus();
        assert.strictEqual(status.backend, 'memory');
    });

    test('mobile api-env rejects localhost in production validation', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../mobile-app/src/config/api-env.ts'),
            'utf8'
        );
        assert.ok(src.includes('PRODUCTION_API_URL'));
        assert.ok(src.includes('localhost'));
        assert.ok(src.includes('validateMobileApiConfig'));
    });

    test('mobile constants define profile and search hub routes', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../mobile-app/src/utils/constants.ts'),
            'utf8'
        );
        assert.ok(src.includes('PROFILE_HUB_ROUTES'));
        assert.ok(src.includes('SEARCH_HUB_ROUTES'));
    });

    test('ProfileScreen wires PROFILE_HUB_ROUTES navigation', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../mobile-app/src/screens/ProfileScreen.tsx'),
            'utf8'
        );
        assert.ok(src.includes('PROFILE_HUB_ROUTES.map'));
    });

    // Allow async tests to finish
    await new Promise((r) => setTimeout(r, 50));

    console.log(`\n${passed} passed, ${failed} failed\n`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
