/**
 * Group A — production infrastructure / deployment configuration.
 *
 * Classification:
 *   STATIC/CONFIGURATION TEST — file contents, ignore rules, compose wiring
 *   UNIT/INTEGRATION TEST — existing fail-closed validators (no network)
 *   LIVE TEST — none. This file does not contact Stripe, S3, Docker daemon, or a VPS.
 *
 * Run: node test/group-a-production-infrastructure-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

const { validateProductionEnv } = require('../src/startup/validate-production-env');

const ROOT = path.join(__dirname, '..');
const BACKUP_KEY = 'a1'.repeat(32);

function read(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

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

function dockerIgnorePatterns(text) {
    return text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
}

function patternMatches(pattern, relPath) {
    const normalized = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
    const pat = pattern.replace(/\\/g, '/');
    if (pat === normalized || pat === path.posix.basename(normalized)) return true;
    if (pat.endsWith('/') && (normalized === pat.slice(0, -1) || normalized.startsWith(pat))) return true;
    if (!pat.includes('*') && (normalized === pat || normalized.startsWith(`${pat}/`))) return true;
    const escaped = pat
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '::GLOBSTAR::')
        .replace(/\*/g, '[^/]*')
        .replace(/::GLOBSTAR::/g, '.*');
    return new RegExp(`^${escaped}$`).test(normalized)
        || new RegExp(`^${escaped}/`).test(normalized)
        || new RegExp(`(^|/)${escaped}$`).test(normalized);
}

function isExcludedByDockerignore(relPath, patterns) {
    let excluded = false;
    for (const pattern of patterns) {
        if (pattern.startsWith('!')) {
            if (patternMatches(pattern.slice(1), relPath)) excluded = false;
            continue;
        }
        if (patternMatches(pattern, relPath)) excluded = true;
    }
    return excluded;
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
    console.log('\nGroup A production infrastructure (STATIC/CONFIGURATION + UNIT)\n');
    console.log('LIVE TEST: none (no Stripe, S3, Docker daemon, or VPS contact)\n');

    const compose = read('docker-compose.production.yml');
    const composeTemplate = read('deployment/templates/docker-compose.production.template.yml');
    const dockerignore = read('.dockerignore');
    const dockerignoreLines = dockerIgnorePatterns(dockerignore);
    const envTemplate = read('.env.production.template');
    const dockerfile = read('Dockerfile.production');

    await test('[STATIC] production compose injects Stripe secrets', () => {
        assert.ok(compose.includes('env_file:'), 'missing env_file');
        assert.ok(compose.includes('.env.production'), 'missing .env.production env_file');
        assert.ok(compose.includes('STRIPE_SECRET_KEY: ${STRIPE_SECRET_KEY}'), 'missing STRIPE_SECRET_KEY interpolation');
        assert.ok(compose.includes('STRIPE_WEBHOOK_SECRET: ${STRIPE_WEBHOOK_SECRET}'), 'missing STRIPE_WEBHOOK_SECRET interpolation');
        assert.ok(composeTemplate.includes('STRIPE_SECRET_KEY: ${STRIPE_SECRET_KEY}'));
        assert.ok(envTemplate.includes('STRIPE_SECRET_KEY='));
        assert.ok(envTemplate.includes('STRIPE_WEBHOOK_SECRET='));
        assert.ok(!/STRIPE_SECRET_KEY:\s*sk_/.test(compose), 'Stripe secret must not be hardcoded');
        assert.ok(!/STRIPE_WEBHOOK_SECRET:\s*whsec_/.test(compose), 'webhook secret must not be hardcoded');
    });

    await test('[STATIC] production compose injects backup secrets and aliases', () => {
        assert.ok(compose.includes('BACKUP_ENCRYPTION_KEY: ${BACKUP_ENCRYPTION_KEY}'));
        assert.ok(compose.includes('BACKUP_S3_ENDPOINT: ${BACKUP_S3_ENDPOINT}'));
        assert.ok(compose.includes('BACKUP_S3_BUCKET: ${BACKUP_S3_BUCKET}'));
        assert.ok(compose.includes('BACKUP_S3_ACCESS_KEY_ID: ${BACKUP_S3_ACCESS_KEY_ID}'));
        assert.ok(compose.includes('BACKUP_S3_ACCESS_KEY: ${BACKUP_S3_ACCESS_KEY}'));
        assert.ok(compose.includes('BACKUP_S3_SECRET_ACCESS_KEY: ${BACKUP_S3_SECRET_ACCESS_KEY}'));
        assert.ok(compose.includes('BACKUP_S3_SECRET_KEY: ${BACKUP_S3_SECRET_KEY}'));
        assert.ok(compose.includes('BACKUP_OFFSITE_REQUIRED: "true"'));
        assert.ok(composeTemplate.includes('BACKUP_S3_ACCESS_KEY: ${BACKUP_S3_ACCESS_KEY}'));
        assert.ok(envTemplate.includes('BACKUP_S3_ACCESS_KEY='));
        assert.ok(envTemplate.includes('BACKUP_S3_SECRET_KEY='));
        assert.ok(!/BACKUP_ENCRYPTION_KEY:\s*['"]?[0-9a-fA-F]{64}/.test(compose));
    });

    await test('[UNIT] missing Stripe secrets still fail closed', () => {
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

    await test('[UNIT] missing backup secrets still fail closed', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({
                BACKUP_ENCRYPTION_KEY: '',
                BACKUP_S3_ENDPOINT: '',
                BACKUP_S3_BUCKET: '',
                BACKUP_S3_ACCESS_KEY_ID: '',
                BACKUP_S3_SECRET_ACCESS_KEY: '',
                BACKUP_S3_ACCESS_KEY: '',
                BACKUP_S3_SECRET_KEY: ''
            }),
            strict: true
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /BACKUP_ENCRYPTION_KEY/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_ENDPOINT/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_BUCKET/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_ACCESS_KEY/.test(e)));
        assert.ok(result.errors.some((e) => /BACKUP_S3_SECRET/.test(e)));
    });

    await test('[UNIT] BACKUP_OFFSITE_REQUIRED=false fails closed', () => {
        const result = validateProductionEnv({
            env: completeProductionEnv({ BACKUP_OFFSITE_REQUIRED: 'false' }),
            strict: true
        });
        assert.strictEqual(result.ok, false);
        assert.ok(result.errors.some((e) => /BACKUP_OFFSITE_REQUIRED/.test(e)));
    });

    await test('[STATIC] .dockerignore excludes secrets, databases, backups, uploads, git', () => {
        const mustExclude = [
            '.env',
            '.env.production',
            '.env.jwt',
            'adsmarket.db',
            'local.db',
            'backups/snapshot.enc',
            'uploads/verification/doc.pdf',
            '.git/config'
        ];
        for (const rel of mustExclude) {
            assert.ok(isExcludedByDockerignore(rel, dockerignoreLines), `expected excluded: ${rel}`);
        }
        const mustKeep = [
            'server.js',
            'package.json',
            'src/startup/validate-production-env.js',
            '.env.example',
            '.env.production.template',
            'public/css/launch.css'
        ];
        for (const rel of mustKeep) {
            assert.ok(!isExcludedByDockerignore(rel, dockerignoreLines), `must remain in build context: ${rel}`);
        }
        assert.ok(dockerignore.includes('uploads'));
        assert.ok(dockerignore.includes('backups'));
        assert.ok(dockerignore.includes('test'));
        assert.ok(dockerignore.includes('node_modules'));
    });

    await test('[STATIC] no hardcoded production secrets in Docker/compose', () => {
        const scanned = [
            compose,
            composeTemplate,
            dockerfile,
            read('deployment/templates/Dockerfile.production.template')
        ].join('\n');
        assert.ok(!/sk_live_[A-Za-z0-9]{10,}/.test(scanned));
        assert.ok(!/sk_test_[A-Za-z0-9]{10,}/.test(scanned));
        assert.ok(!/whsec_[A-Za-z0-9]{10,}/.test(scanned));
        assert.ok(!/JWT_SECRET:\s*['"][^$'{]/.test(scanned));
        assert.ok(!/BACKUP_S3_SECRET[A-Z_]*:\s*['"][^$'{]/.test(scanned));
        assert.ok(!/ENV\s+JWT_SECRET=/.test(dockerfile));
        assert.ok(!/ENV\s+STRIPE_SECRET_KEY=/.test(dockerfile));
        assert.ok(dockerfile.includes('NODE_ENV=production'));
        assert.ok(dockerfile.includes('PRODUCTION_DEPLOYMENT=true'));
    });

    await test('[STATIC] Grafana has no default/hardcoded production password', () => {
        assert.ok(!compose.includes(':-admin'), 'Grafana must not default to admin');
        assert.ok(!/GF_SECURITY_ADMIN_PASSWORD:\s*admin\b/.test(compose));
        assert.ok(compose.includes('GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD:?GRAFANA_PASSWORD is required}'));
        assert.ok(envTemplate.includes('GRAFANA_PASSWORD='));
        assert.ok(!/GRAFANA_PASSWORD=.+/.test(envTemplate.split('\n').find((l) => l.startsWith('GRAFANA_PASSWORD=')) || 'GRAFANA_PASSWORD='));
    });

    await test('[STATIC] production mode is forced in compose', () => {
        assert.ok(compose.includes('NODE_ENV: production'));
        assert.ok(compose.includes('PRODUCTION_DEPLOYMENT: "true"'));
    });

    console.log(`\nGroup A production infrastructure results: ${passed} passed, ${failed} failed`);
    process.exitCode = failed ? 1 : 0;
}

run().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
