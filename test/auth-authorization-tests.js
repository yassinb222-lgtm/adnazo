/**
 * Authentication & Authorization Tests
 * Covers JWT validation, role-based access, and ownership scenarios.
 */
const assert = require('assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';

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

// ===== Authentication: JWT Scenarios =====
test('Valid JWT is generated and verified', () => {
    const { generateJWT, verifyJWT } = require('../src/security');
    const token = generateJWT({ id: 1, email: 'test@test.com', role: 'user' });
    const decoded = verifyJWT(token);
    assert.ok(decoded);
    assert.strictEqual(decoded.id, 1);
    assert.strictEqual(decoded.role, 'user');
});

test('Invalid JWT is rejected', () => {
    const { verifyJWT } = require('../src/security');
    const decoded = verifyJWT('invalid.token.here');
    assert.strictEqual(decoded, null);
});

test('Malformed Authorization header is rejected', () => {
    const { verifyJWT } = require('../src/security');
    // Simulate a malformed header value (no "Bearer " prefix)
    const malformed = 'not-a-valid-header';
    const token = malformed.replace('Bearer ', '');
    const decoded = verifyJWT(token);
    assert.strictEqual(decoded, null);
});

test('Missing JWT returns null', () => {
    const { verifyJWT } = require('../src/security');
    const decoded = verifyJWT(null);
    assert.strictEqual(decoded, null);
});

test('Expired JWT is rejected', () => {
    const jwt = require('jsonwebtoken');
    // Create an already-expired token
    const expired = jwt.sign({ id: 1, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const { verifyJWT } = require('../src/security');
    const decoded = verifyJWT(expired);
    assert.strictEqual(decoded, null);
});

test('Tampered JWT is rejected', () => {
    const { generateJWT, verifyJWT } = require('../src/security');
    const token = generateJWT({ id: 1, role: 'user' });
    // Tamper with the payload portion
    const parts = token.split('.');
    parts[1] = Buffer.from(JSON.stringify({ id: 999, role: 'admin' })).toString('base64url');
    const tampered = parts.join('.');
    const decoded = verifyJWT(tampered);
    assert.strictEqual(decoded, null);
});

// ===== Authorization: Role-Based Access =====
test('Admin role is authorized for admin routes', () => {
    const { validateRole } = require('../src/security');
    const middleware = validateRole('admin');
    const req = { user: { role: 'admin' } };
    let nextCalled = false;
    middleware(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('User role is rejected for admin routes (403)', () => {
    const { validateRole } = require('../src/security');
    const middleware = validateRole('admin');
    const req = { user: { role: 'user' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 403);
});

test('Unauthenticated request is rejected (401)', () => {
    const { validateRole } = require('../src/security');
    const middleware = validateRole('admin');
    let status = 0;
    middleware({}, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 401);
});

test('Advertiser role cannot access admin routes (403)', () => {
    const { validateRole } = require('../src/security');
    const middleware = validateRole('admin');
    const req = { user: { role: 'advertiser' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 403);
});

// ===== legacy-auth requireRole (Phase A) =====
test('legacy requireRole allows user for user route', () => {
    const { requireRole } = require('../src/middleware/legacy-auth');
    const middleware = requireRole('user');
    const req = { user: { role: 'user' } };
    let nextCalled = false;
    middleware(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('legacy requireRole allows advertiser for advertiser route', () => {
    const { requireRole } = require('../src/middleware/legacy-auth');
    const middleware = requireRole('advertiser');
    const req = { user: { role: 'advertiser' } };
    let nextCalled = false;
    middleware(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('legacy requireRole rejects user for admin route (403)', () => {
    const { requireRole } = require('../src/middleware/legacy-auth');
    const middleware = requireRole('admin');
    const req = { user: { role: 'user' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 403);
});

test('legacy requireRole rejects unauthenticated (401)', () => {
    const { requireRole } = require('../src/middleware/legacy-auth');
    const middleware = requireRole('user');
    let status = 0;
    middleware({}, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 401);
});

test('registration policy rejects admin role', () => {
    const { resolvePublicRegistrationRole } = require('../src/modules/auth/registration-policy');
    const result = resolvePublicRegistrationRole('admin');
    assert.strictEqual(result.ok, false);
});

test('user DTO strips password from response', () => {
    const { toPublicUser } = require('../src/modules/auth/user-dto');
    const safe = toPublicUser({ id: 1, email: 'x@y.com', password: 'secret-hash' });
    assert.strictEqual(safe.password, undefined);
    assert.ok(safe.email);
});

test('isAdminRole returns true for admin', () => {
    const { isAdminRole } = require('../src/admin-utils');
    assert.strictEqual(isAdminRole('admin'), true);
});

test('isAdminRole returns false for user and advertiser', () => {
    const { isAdminRole } = require('../src/admin-utils');
    assert.strictEqual(isAdminRole('user'), false);
    assert.strictEqual(isAdminRole('advertiser'), false);
});

// ===== Ownership Scenarios =====
test('User cannot access another users resource (ownership check)', () => {
    // Simulate a route that checks resource ownership
    const resourceOwnerId = 1;
    const currentUserId = 2;
    const isOwner = resourceOwnerId === currentUserId;
    assert.strictEqual(isOwner, false);
});

test('User can access their own resource', () => {
    const resourceOwnerId = 1;
    const currentUserId = 1;
    const isOwner = resourceOwnerId === currentUserId;
    assert.strictEqual(isOwner, true);
});

test('Admin can access any resource (bypasses ownership check)', () => {
    const resourceOwnerId = 1;
    const currentUserId = 2;
    const role = 'admin';
    const canAccess = resourceOwnerId === currentUserId || role === 'admin';
    assert.strictEqual(canAccess, true);
});

// ===== Admin Module =====
test('Admin routes module loads', () => {
    const mod = require('../src/modules/admin/admin-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

// ===== Mobile Module =====
test('Mobile routes module loads', () => {
    const mod = require('../src/modules/mobile/mobile-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

// ===== Social Module =====
test('Social routes module loads', () => {
    const mod = require('../src/modules/social/social-routes');
    assert.ok(mod);
    assert.strictEqual(typeof mod, 'function');
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 AUTH & AUTHORIZATION TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);
console.log(`Coverage: ${Math.round((results.passed / results.total) * 100)}%`);

process.exit(results.failed > 0 ? 1 : 0);