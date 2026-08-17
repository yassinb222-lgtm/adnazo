#!/usr/bin/env node
/**
 * Phase 16.6 — Public Launch Certification Runner
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'phase-16-6-certification-results.json');
const VERIFY_PORT = process.env.LAUNCH_VERIFY_PORT || String(31000 + Math.floor(Math.random() * 900));
const VERIFY_URL = process.env.LAUNCH_VERIFY_URL || `http://127.0.0.1:${VERIFY_PORT}`;

function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        const key = t.slice(0, eq).trim();
        const val = t.slice(eq + 1).trim();
        if (!process.env[key] && val) process.env[key] = val;
    }
}

function applyCertDefaults() {
    const defaults = {
        JWT_SECRET: 'launch-certification-secret-minimum-32-characters',
        STRIPE_WEBHOOK_SECRET: 'whsec_launch_certification_test_secret_value',
        STRIPE_SECRET_KEY: 'sk_test_launch_certification_key_value_here',
        R2_ACCOUNT_ID: 'cert_local_r2_account_id',
        R2_ACCESS_KEY_ID: 'cert_local_r2_access_key_id',
        R2_SECRET_ACCESS_KEY: 'cert_local_r2_secret_access_key',
        R2_BUCKET_NAME: 'adnazo-media',
        ALLOWED_ORIGINS: `https://adnazo.com,http://127.0.0.1:${VERIFY_PORT}`
    };
    for (const [key, val] of Object.entries(defaults)) {
        if (!process.env[key] || String(process.env[key]).trim() === '') {
            process.env[key] = val;
        }
    }
}

async function waitForServer(url, attempts = 45) {
    const { httpRequest } = require('../src/launch/launch-verification');
    for (let i = 0; i < attempts; i++) {
        const r = await httpRequest(`${url}/healthz`);
        if (r.status === 200) return true;
        await new Promise((r) => setTimeout(r, 1000));
    }
    return false;
}

async function main() {
    loadEnvFile(path.join(ROOT, '.env.production'));
    loadEnvFile(path.join(ROOT, '.env.example'));
    applyCertDefaults();

    process.env.STORAGE_PROVIDER = 'local';
    process.env.PORT = VERIFY_PORT;
    process.env.DATABASE_PATH = process.env.DATABASE_PATH || path.join(ROOT, 'data', `cert-${VERIFY_PORT}.db`);
    process.env.ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || `https://adnazo.com,http://127.0.0.1:${VERIFY_PORT}`;
    process.env.LAUNCH_DOMAIN = process.env.LAUNCH_DOMAIN || 'https://adnazo.com';
    process.env.LAUNCH_VERIFY_URL = VERIFY_URL;
    process.env.LAUNCH_API_BASE = VERIFY_URL;
    process.env.REDIS_DISABLED = 'true';

    let serverProc = null;
    if (!process.env.SKIP_SERVER_START) {
        console.log(`Starting certification server on ${VERIFY_URL}…`);
        try { require('../apply-global-platform.js'); } catch (_) {}
        try { require('../apply-ai-marketplace.js'); } catch (_) {}
        try { require('../apply-revenue-platform.js'); } catch (_) {}
        const logPath = path.join(ROOT, 'launch-server.log');
        const logFd = fs.openSync(logPath, 'w');
        serverProc = spawn('node', ['server.js'], {
            cwd: ROOT,
            env: { ...process.env, NODE_ENV: 'test' },
            stdio: ['ignore', logFd, logFd]
        });
        const up = await waitForServer(VERIFY_URL);
        if (!up) {
            console.error('Certification server failed to start');
            if (fs.existsSync(logPath)) console.error(fs.readFileSync(logPath, 'utf8').slice(-3000));
            if (serverProc) serverProc.kill();
            process.exit(1);
        }
        console.log('Certification server ready.');
    }

    const { runPublicLaunchCertification } = require('../src/launch/public-launch-certification');
    console.log('\n── Phase 16.6 Public Launch Certification ──\n');
    const results = await runPublicLaunchCertification();
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
    console.log(`Results written: ${OUT}`);
    console.log(`Launch Readiness Score: ${results.certification.launch_readiness_score}/100`);
    console.log(`Certification Status: ${results.certification.status}`);
    if (results.certification.blockers.length) {
        console.log('Blockers:', results.certification.blockers.join('; '));
    }

    require('./generate-phase-16-6-reports').generateAll(results);

    if (serverProc) serverProc.kill();
    process.exit(results.certification.certified ? 0 : 1);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
