/**
 * Group A1 / A4 — production environment fail-closed + backup DR gate.
 * Run: node test/group-a-production-env-tests.js
 */
const assert = require('assert');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { validateProductionEnv } = require('../src/startup/validate-production-env');
const { resolveRuntimeMode, isHardenedPublicRuntime } = require('../src/startup/runtime-mode');
const {
    createCorsOriginDelegate,
    shouldApplyGlobalRateLimit
} = require('../src/startup/http-security-runtime');
const { getSocketCorsOptions } = require('../src/startup/socket-cors');

const BACKUP_KEY = 'a1'.repeat(32);

function completeProductionEnv(overrides = {}) {
    return {
        NODE_ENV: 'production',
        PRODUCTION_DEPLOYMENT: 'true',
        JWT_SECRET: 'x'.repeat(40),
        ALLOWED_ORIGINS: 'https://adnazo.com',
        STRIPE_SECRET_KEY: 'sk_test_' + 'x'.repeat(24),
        STRIPE_WEBHOOK_SECRET: 'whsec_' + 'x'.repeat(24),
        BACKUP_ENCRYPTION_KEY: BACKUP_KEY,
        BACKUP_OFFSITE_REQUIRED: 'true',
        BACKUP_S3_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
        BACKUP_S3_BUCKET: 'adnazo-backups',
        BACKUP_S3_ACCESS_KEY_ID: 'backup-access-key-id',
        BACKUP_S3_SECRET_ACCESS_KEY: 'backup-secret-access-key',
        ...overrides
    };
}

function corsAllows(delegate, origin) {
    return new Promise((resolve) => {
        delegate(origin, (err, allow) => {
            resolve({ err, allow });
        });
    });
}

let passed = 0;
let failed = 0;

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

async function run() {
    console.log('\nGroup A production environment fail-closed\n');

    await test('production with missing Stripe secrets fails', () => {
        const missingKey = validateProductionEnv({
            env: completeProductionEnv({ STRIPE_SECRET_KEY: '' }),
            strict: true
        });
        assert.strictEqual(missingKey.ok, false);
        assert.ok(missingKey.errors.some((e) => /STRIPE_SECRET_KEY/.test(e)));

        const missingWebhook = validateProductionEnv({
            env: completeProductionEnv({ STRIPE_WEBHOOK_SECRET: '' }),
            strict: true
        });
        assert.strictEqual(missingWebhook.ok, false);
        assert.ok(missingWebhook.errors.some((e) => /STRIPE_WEBHOOK_SECRET/.test(e)));
    });

    await test('production with missing backup encryption key fails', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({ BACKUP_ENCRYPTION_KEY: '' }),
            strict: true
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /BACKUP_ENCRYPTION_KEY/.test(e)));
    });

    await test('production with missing S3 credentials fails', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({
                BACKUP_S3_BUCKET: '',
                BACKUP_S3_ACCESS_KEY_ID: '',
                BACKUP_S3_SECRET_ACCESS_KEY: '',
                BACKUP_S3_ACCESS_KEY: '',
                BACKUP_S3_SECRET_KEY: ''
            }),
            strict: true
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /BACKUP_S3_BUCKET/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_ACCESS_KEY/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_SECRET/.test(e)));
    });

    await test('production with complete backup configuration passes', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv(),
            strict: true
        });
        assert.strictEqual(result.ok, true, result.errors.join('; '));
    });

    await test('BACKUP_S3_ACCESS_KEY alias is accepted', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({
                BACKUP_S3_ACCESS_KEY_ID: '',
                BACKUP_S3_SECRET_ACCESS_KEY: '',
                BACKUP_S3_ACCESS_KEY: 'alias-access-key',
                BACKUP_S3_SECRET_KEY: 'alias-secret-key'
            }),
            strict: true
        });
        assert.strictEqual(result.ok, true, result.errors.join('; '));
    });

    await test('BACKUP_OFFSITE_REQUIRED=false is rejected in production', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({ BACKUP_OFFSITE_REQUIRED: 'false' }),
            strict: true
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /BACKUP_OFFSITE_REQUIRED/.test(e)));
    });

    await test('ambiguous NODE_ENV=prod fails safely', () => {
        const resolved = resolveRuntimeMode({ NODE_ENV: 'prod' });
        assert.strictEqual(resolved.ok, false);
        const result = validateProductionEnv({
            env: { NODE_ENV: 'prod', JWT_SECRET: 'x'.repeat(40) },
            strict: false
        });
        assert.strictEqual(result.ok, false);
        assert.strictEqual(isHardenedPublicRuntime({ NODE_ENV: 'prod' }), true);
        assert.strictEqual(shouldApplyGlobalRateLimit({ NODE_ENV: 'prod' }), true);
    });

    await test('PRODUCTION_DEPLOYMENT without NODE_ENV=production fails', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({ NODE_ENV: 'development', PRODUCTION_DEPLOYMENT: 'true' })
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /PRODUCTION_DEPLOYMENT/.test(e)));
    });

    await test('NODE_ENV=test remains non-strict', () => {
        const result = validateProductionEnv({
            env: { NODE_ENV: 'test' }
        });
        assert.strictEqual(result.ok, true);
        assert.strictEqual(shouldApplyGlobalRateLimit({ NODE_ENV: 'test' }), false);
        assert.strictEqual(isHardenedPublicRuntime({ NODE_ENV: 'test' }), false);
    });

    await test('production CORS remains allowlist-based', async () => {
        const delegate = createCorsOriginDelegate(completeProductionEnv());
        const allowed = await corsAllows(delegate, 'https://adnazo.com');
        const blocked = await corsAllows(delegate, 'https://evil.example');
        assert.strictEqual(allowed.err, null);
        assert.ok(blocked.err);
        const socket = getSocketCorsOptions(completeProductionEnv());
        assert.deepStrictEqual(socket.origin, ['https://adnazo.com']);
    });

    await test('production rate limiting remains enabled', () => {
        assert.strictEqual(shouldApplyGlobalRateLimit(completeProductionEnv()), true);
        assert.strictEqual(shouldApplyGlobalRateLimit({ NODE_ENV: 'development' }), false);
        assert.strictEqual(shouldApplyGlobalRateLimit({ NODE_ENV: 'production' }), true);
    });

    await test('unset NODE_ENV is not treated as public production', () => {
        const resolved = resolveRuntimeMode({ NODE_ENV: '' });
        assert.strictEqual(resolved.ok, true);
        assert.strictEqual(resolved.hardened, false);
        assert.strictEqual(shouldApplyGlobalRateLimit({ NODE_ENV: '' }), false);
    });

    console.log(`\nGroup A production env results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
