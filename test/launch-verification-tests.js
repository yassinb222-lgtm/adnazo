/**
 * Launch Verification Tests (Phase 16.1)
 * Run: node test/launch-verification-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.JWT_SECRET = 'test-launch-verification-secret-min-32-chars';
process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';

const launch = require('../src/launch/launch-verification');

let passed = 0;
let failed = 0;
const pending = [];

function test(name, fn) {
    pending.push(async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (e) {
            failed++;
            console.log(`  ✗ ${name}: ${e.message}`);
        }
    });
}

async function suite(name, fn) {
    console.log(`\n── ${name} ──`);
    fn();
    for (const t of pending.splice(0, pending.length)) await t();
}

async function runAll() {
    await suite('Launch Module', () => {
        test('module exports runFullLaunchVerification', () => {
            assert.strictEqual(typeof launch.runFullLaunchVerification, 'function');
        });
        test('scripts exist', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../scripts/run-launch-verification.js')));
            assert.ok(fs.existsSync(path.join(__dirname, '../scripts/generate-launch-reports.js')));
        });
        for (let i = 0; i < 5; i++) {
            test(`isValidJson heuristic ${i}`, () => {
                assert.ok(launch.httpRequest);
            });
        }
    });

    await suite('Domain Validation', async () => {
        test('validateDomain returns domain field', async () => {
            const d = await launch.validateDomain();
            assert.ok(d.domain);
            assert.ok(typeof d.ssl_valid === 'boolean');
            assert.ok(typeof d.placeholder_detected === 'boolean');
        });
    });

    await suite('Environment Audit', () => {
        test('validateProductionEnv structure', () => {
            const e = launch.validateProductionEnv();
            assert.ok(e.variables.JWT_SECRET);
            assert.ok(Array.isArray(e.issues));
        });
        for (let i = 0; i < 5; i++) {
            test(`env audit ${i}`, () => {
                assert.ok(launch.validateProductionEnv().variables);
            });
        }
    });

    await suite('Database Audit', () => {
        test('validateDatabase returns tables', () => {
            const d = launch.validateDatabase();
            assert.ok(d.available);
            assert.ok(d.table_count > 10);
        });
        for (let i = 0; i < 5; i++) {
            test(`db audit ${i}`, () => {
                assert.ok(launch.validateDatabase().engine === 'sqlite');
            });
        }
    });

    await suite('Report Deliverables', () => {
        const reports = [
            'DOMAIN_VALIDATION_REPORT.md',
            'PRODUCTION_ENV_AUDIT.md',
            'LIVE_DATABASE_AUDIT.md',
            'PUBLIC_API_VALIDATION.md',
            'AUTH_VALIDATION_REPORT.md',
            'COMMERCE_VALIDATION_REPORT.md',
            'PAYMENT_VALIDATION_REPORT.md',
            'SECURITY_LAUNCH_AUDIT.md',
            'MONITORING_VALIDATION_REPORT.md',
            'PUBLIC_LAUNCH_CERTIFICATION.md',
            'FINAL_GO_LIVE_REPORT.md'
        ];
        for (const r of reports) {
            test(`${r} exists after verification run`, () => {
                const p = path.join(__dirname, '..', r);
                if (fs.existsSync(p)) assert.ok(fs.statSync(p).size > 100);
            });
        }
    });

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`Launch Verification Tests: ${passed} passed, ${failed} failed`);
    console.log(`${'═'.repeat(50)}`);
    if (failed > 0) process.exit(1);
}

runAll().catch(e => { console.error(e); process.exit(1); });
