#!/usr/bin/env node
/**
 * Run Phase 16.1 Launch Verification
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'launch-verification-results.json');
const VERIFY_PORT = process.env.LAUNCH_VERIFY_PORT || '3099';
const VERIFY_URL = `http://127.0.0.1:${VERIFY_PORT}`;

function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        const key = t.slice(0, eq).trim();
        const val = t.slice(eq + 1).trim();
        if (/REPLACE_|your_|CHANGE_THIS/i.test(val)) continue;
        if (!process.env[key]) process.env[key] = val;
    }
}

async function waitForServer(url, attempts = 45) {
    const { httpRequest } = require('../src/launch/launch-verification');
    for (let i = 0; i < attempts; i++) {
        const r = await httpRequest(`${url}/healthz`);
        if (r.status === 200) return true;
        await new Promise(r => setTimeout(r, 1000));
    }
    return false;
}

async function main() {
    loadEnvFile(path.join(ROOT, '.env.production'));
    loadEnvFile(path.join(ROOT, '.env.example'));
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'launch-verification-secret-minimum-32-characters-long';
    process.env.NODE_ENV = 'production';
    process.env.REDIS_DISABLED = 'true';
    process.env.PORT = VERIFY_PORT;
    process.env.ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || 'http://localhost:3000,https://adnazo.com,http://127.0.0.1:3099';
    process.env.LAUNCH_VERIFY_URL = VERIFY_URL;
    process.env.LAUNCH_API_BASE = VERIFY_URL;

    let serverProc = null;
    if (!process.env.SKIP_SERVER_START) {
        console.log(`Starting verification server on port ${VERIFY_PORT}…`);
        try { require('../apply-global-platform.js'); } catch (_) {}
        try { require('../apply-ai-marketplace.js'); } catch (_) {}
        try { require('../apply-revenue-platform.js'); } catch (_) {}
        const logPath = path.join(ROOT, 'launch-server.log');
        const logFd = fs.openSync(logPath, 'w');
        serverProc = spawn('node', ['server.js'], {
            cwd: ROOT,
            env: { ...process.env },
            stdio: ['ignore', logFd, logFd]
        });
        const up = await waitForServer(VERIFY_URL);
        if (!up) {
            console.error('Verification server failed to start');
            if (fs.existsSync(logPath)) console.error(fs.readFileSync(logPath, 'utf8').slice(-2000));
            serverProc.kill();
            process.exit(1);
        }
        console.log('Verification server ready.');
    }

    const { runFullLaunchVerification } = require('../src/launch/launch-verification');
    console.log('\n── Launch Verification (Phase 16.1) ──\n');
    const results = await runFullLaunchVerification();
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
    console.log(`Results: ${OUT}`);
    console.log(`Status: ${results.certification.status}`);
    if (results.certification.blockers.length) {
        console.log('Blockers:', results.certification.blockers.join('; '));
    }

    require('./generate-launch-reports').generateAllReports(results);
    if (serverProc) serverProc.kill();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
