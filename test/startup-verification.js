/**
 * Application Startup Verification
 * Phase 1 - Reality Fix: Security Foundation
 *
 * Scenario A: JWT_SECRET configured (app starts, auth works)
 * Scenario B: JWT_SECRET missing (app refuses to start, non-zero exit)
 */
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const assert = require('assert');

const SERVER_PATH = path.join(__dirname, '..', 'server.js');
const TEST_SECRET = 'test-development-secret-please-change';
const PORT = 3000;

const results = { total: 0, passed: 0, failed: 0 };
function test(name, fn) {
    results.total++;
    try {
        fn();
        results.passed++;
        console.log(`  ✅ ${name}`);
    } catch (err) {
        results.failed++;
        console.log(`  ❌ ${name}: ${err.message}`);
    }
}

function request(method, url, body, token) {
    return new Promise((resolve, reject) => {
        const data = body ? JSON.stringify(body) : null;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const req = http.request({ host: '127.0.0.1', port: PORT, path: url, method, headers }, (res) => {
            let raw = '';
            res.on('data', (c) => raw += c);
            res.on('end', () => {
                let parsed = null;
                try { parsed = JSON.parse(raw); } catch (e) {}
                resolve({ status: res.statusCode, body: parsed });
            });
        });
        req.on('error', reject);
        if (data) req.write(data);
        req.end();
    });
}

function waitForServer(child, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        const start = Date.now();
        const interval = setInterval(() => {
            request('GET', '/api/health')
                .then(() => { clearInterval(interval); resolve(); })
                .catch(() => {
                    if (Date.now() - start > timeoutMs) {
                        clearInterval(interval);
                        reject(new Error('Server did not become ready in time'));
                    }
                });
        }, 500);
    });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function runScenarioA() {
    console.log('\n📋 SCENARIO A - JWT_SECRET CONFIGURED');
    console.log('Starting server with a valid test JWT_SECRET...');
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = 'development';

    const child = spawn('node', [SERVER_PATH], {
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdoutLog = '';
    let stderrLog = '';
    child.stdout.on('data', d => { stdoutLog += d.toString(); });
    child.stderr.on('data', d => { stderrLog += d.toString(); });

    try {
        await waitForServer(child);
        test('Application starts successfully with JWT_SECRET', () => { assert.ok(true); });

        // Health endpoint
        const health = await request('GET', '/api/health');
        test('Health endpoint returns ok', () => {
            assert.strictEqual(health.status, 200);
            assert.strictEqual(health.body.status, 'ok');
        });

        // Register a new user
        const email = `startup-test-${Date.now()}@test.com`;
        const reg = await request('POST', '/api/register', { full_name: 'Startup Test', email, password: 'StrongPass123!' });
        test('Registration works', () => {
            assert.strictEqual(reg.status, 200);
            assert.strictEqual(reg.body.success, true);
        });

        // Login
        const login = await request('POST', '/api/login', { email, password: 'StrongPass123!' });
        test('Login returns a JWT token', () => {
            assert.strictEqual(login.status, 200);
            assert.ok(login.body.token, 'Login should return a token');
        });
        const token = login.body.token;

        // Protected route WITH valid token
        const protectedWithToken = await request('GET', '/api/my-audit-logs', null, token);
        test('Protected route with valid JWT succeeds', () => {
            assert.notStrictEqual(protectedWithToken.status, 401, 'Protected route should not return 401 with valid token');
            assert.notStrictEqual(protectedWithToken.status, 403, 'Protected route should not return 403 for own logs');
        });

        // Protected route WITHOUT token
        const protectedNoToken = await request('GET', '/api/my-audit-logs');
        test('Protected route without token is denied (401)', () => {
            assert.strictEqual(protectedNoToken.status, 401);
        });

        // Protected route with INVALID token
        const protectedBadToken = await request('GET', '/api/my-audit-logs', null, 'invalid.token.here');
        test('Protected route with invalid token is denied (401)', () => {
            assert.strictEqual(protectedBadToken.status, 401);
        });

        // Admin route with non-admin user token. Should be 403 (requireRole)
        const adminRouteAsUser = await request('GET', '/api/admin/dashboard', null, token);
        test('Non-admin user cannot access admin route (403)', () => {
            assert.strictEqual(adminRouteAsUser.status, 403);
        });
    } catch (err) {
        test('Scenario A verification', () => { throw err; });
    } finally {
        child.kill('SIGTERM');
        await sleep(500);
        delete process.env.JWT_SECRET;
        delete process.env.NODE_ENV;
    }
}

async function runScenarioB() {
    console.log('\n📋 SCENARIO B - JWT_SECRET MISSING');
    console.log('Starting server WITHOUT JWT_SECRET...');

    // Ensure JWT_SECRET is not set
    delete process.env.JWT_SECRET;

    const child = spawn('node', [SERVER_PATH], {
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    return new Promise((resolve) => {
        let stderrLog = '';
        let exited = false;
        child.stderr.on('data', d => { stderrLog += d.toString(); });
        child.on('exit', (code) => {
            exited = true;
            test('Application refuses to start without JWT_SECRET (non-zero exit)', () => {
                assert.notStrictEqual(code, 0, `Expected non-zero exit code, got ${code}`);
            });
            test('Error message clearly indicates JWT_SECRET is required', () => {
                assert.ok(stderrLog.includes('JWT_SECRET is required but not configured'), `stderr: ${stderrLog}`);
            });
            test('No secret value is printed in error output', () => {
                assert.ok(!/[A-Za-z0-9+/]{40,}={0,2}/.test(stderrLog), 'No long secret-like value in output');
            });
            resolve();
        });
        // Safety timeout
        setTimeout(() => {
            if (!exited) {
                child.kill('SIGKILL');
                test('Application exits without JWT_SECRET', () => { throw new Error('Server did not exit - it started without JWT_SECRET!'); });
                resolve();
            }
        }, 8000);
    });
}

(async () => {
    console.log('🚀 App Startup Verification - Phase 1 Security Foundation');
    await runScenarioA();
    await runScenarioB();

    console.log('\n' + '='.repeat(60));
    console.log('📊 STARTUP VERIFICATION RESULTS');
    console.log('='.repeat(60));
    console.log(`Total: ${results.total}`);
    console.log(`Passed: ${results.passed}`);
    console.log(`Failed: ${results.failed}`);
    process.exit(results.failed > 0 ? 1 : 0);
})();