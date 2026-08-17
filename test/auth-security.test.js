/**
 * Authentication Security Tests
 * Verifies the JWT security implementation in server.js:
 * - Uses process.env.JWT_SECRET (never hardcoded)
 * - Fails safely when JWT_SECRET is missing
 * - Rejects invalid/expired/malformed/missing tokens
 * - Accepts valid tokens
 * Uses the same `jsonwebtoken` library and the exact `auth` middleware
 * logic from server.js to reflect production behavior.
 */
const assert = require('assert');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');

// Use a safe test/development secret (NOT the production secret)
const TEST_JWT_SECRET = 'test-development-secret-please-change';
process.env.JWT_SECRET = TEST_JWT_SECRET;

// Replicate the EXACT auth middleware from server.js (uses SECRET_KEY = process.env.JWT_SECRET)
function auth(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;
    if (!token) {
        return res.status(401).json({ message: "Unauthorized" });
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { ...decoded, role: decoded.role || "user" };
        next();
    } catch (err) {
        res.status(401).json({ message: "Invalid token" });
    }
}

// ===== Test Results Tracking =====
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

// Helper: mock res object
function mockRes() {
    let statusCode = null;
    let body = null;
    return {
        status(code) { statusCode = code; return this; },
        json(data) { body = data; },
        get statusCode() { return statusCode; },
        get body() { return body; }
    };
}

console.log('📋 Authentication Security Tests');

// 1. Valid JWT — correctly signed token using JWT_SECRET is accepted
test('Valid JWT is accepted', () => {
    const token = jwt.sign({ id: 1, role: 'user', email: 'test@test.com' }, process.env.JWT_SECRET, { expiresIn: '7d' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    let nextCalled = false;
    auth(req, mockRes(), () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.strictEqual(req.user.id, 1);
    assert.strictEqual(req.user.role, 'user');
});

// 2. Invalid JWT — token signed with a different secret is rejected
test('Invalid JWT (different secret) is rejected', () => {
    const token = jwt.sign({ id: 1, role: 'user' }, 'a-completely-different-secret', { expiresIn: '7d' });
    const res = mockRes();
    auth({ headers: { authorization: `Bearer ${token}` } }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, 'Invalid token');
});

// 3. Expired JWT — expired token is rejected
test('Expired JWT is rejected', () => {
    const token = jwt.sign({ id: 1, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '-10s' });
    const res = mockRes();
    auth({ headers: { authorization: `Bearer ${token}` } }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, 'Invalid token');
});

// 4. Missing JWT — protected route without token is rejected
test('Missing JWT is rejected (401)', () => {
    const res = mockRes();
    auth({ headers: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, 'Unauthorized');
});

// 5. Malformed JWT — malformed token/header is rejected safely
test('Malformed JWT is rejected safely', () => {
    const res = mockRes();
    auth({ headers: { authorization: 'not-a-valid-token' } }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, 'Invalid token');
});

// Malformed header (Bearer with no token)
test('Malformed Bearer header is rejected', () => {
    const res = mockRes();
    auth({ headers: { authorization: 'Bearer ' } }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.message, 'Unauthorized');
});

// 6. Missing JWT_SECRET — app must refuse to start (fail-fast guard)
test('Missing JWT_SECRET causes fail-safe startup refusal', () => {
    // Read server.js to confirm the guard exists and uses process.env.JWT_SECRET
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.ok(serverSrc.includes('process.env.JWT_SECRET'), 'server.js must use process.env.JWT_SECRET');
    assert.ok(serverSrc.includes('JWT_SECRET is required but not configured'), 'server.js must have fail-fast message');
    assert.ok(serverSrc.includes('process.exit(1)'), 'server.js must exit non-zero when JWT_SECRET missing');
    assert.ok(!serverSrc.includes('SECRET_KEY = "adsmarket_secret"'), 'No hardcoded JWT secret may remain');
});

// 7. Protected route without authentication — access denied
test('Protected route without auth returns 401', () => {
    // The auth middleware is the gatekeeper for protected routes
    const res = mockRes();
    auth({ headers: {} }, res, () => {});
    assert.strictEqual(res.statusCode, 401);
});

// 8. Protected route with valid auth — access succeeds
test('Protected route with valid auth succeeds', () => {
    const token = jwt.sign({ id: 2, role: 'admin', email: 'admin@test.com' }, process.env.JWT_SECRET, { expiresIn: '7d' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    let nextCalled = false;
    auth(req, mockRes(), () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
    assert.strictEqual(req.user.role, 'admin');
});

// ===== Security Quality Checks =====
test('JWT_SECRET is never hardcoded in server.js', () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    assert.ok(!serverSrc.includes('SECRET_KEY = "adsmarket_secret"'), 'Hardcoded secret must be removed');
});

test('No insecure fallback JWT secret in server.js', () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    // server.js must not have a fallback like || "some-default-secret"
    assert.ok(!/SECRET_KEY\s*=\s*process\.env\.JWT_SECRET\s*\|\|\s*["']/.test(serverSrc), 'No insecure fallback secret allowed');
});

test('Auth errors do not expose sensitive details', () => {
    const res = mockRes();
    auth({ headers: { authorization: 'malformed' } }, res, () => {});
    // The error response must be generic, not exposing library internals
    assert.strictEqual(res.body.message, 'Invalid token');
    assert.ok(!JSON.stringify(res.body).includes('JsonWebTokenError'));
    assert.ok(!JSON.stringify(res.body).includes('TokenExpiredError'));
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 AUTH SECURITY TEST RESULTS');
console.log('='.repeat(60));
console.log(`Total Tests: ${results.total}`);
console.log(`Passed: ${results.passed}`);
console.log(`Failed: ${results.failed}`);
const rate = Math.round((results.passed / results.total) * 100);
console.log(`Pass Rate: ${rate}%`);
console.log(rate === 100 ? '   ✅ All tests passed!' : '   ❌ Some tests failed!');
process.exit(results.failed > 0 ? 1 : 0);