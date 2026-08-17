/**
 * HTTP Security Middleware Tests
 * Validates Phase 12.1 security hardening: validation, upload, CORS, rate limiting, error sanitization, token revocation.
 */
const assert = require('assert');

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

// ===== Validation Middleware (Task 1) =====
test('validateBody: valid payload passes', () => {
    const { validateBody } = require('../../src/middleware/validation');
    const middleware = validateBody({ name: { type: 'string', required: true } });
    const req = { body: { name: 'test' } };
    let nextCalled = false;
    middleware(req, { status: () => ({ json: () => {} }) }, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('validateBody: missing required field returns 400', () => {
    const { validateBody } = require('../../src/middleware/validation');
    const middleware = validateBody({ name: { type: 'string', required: true } });
    const req = { body: {} };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateBody: invalid type returns 400', () => {
    const { validateBody } = require('../../src/middleware/validation');
    const middleware = validateBody({ age: { type: 'integer', required: true } });
    const req = { body: { age: 'not-a-number' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateParams: valid integer passes', () => {
    const { validateParams } = require('../../src/middleware/validation');
    const middleware = validateParams({ id: { type: 'integer' } });
    const req = { params: { id: '123' } };
    let nextCalled = false;
    middleware(req, {}, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('validateParams: invalid integer returns 400', () => {
    const { validateParams } = require('../../src/middleware/validation');
    const middleware = validateParams({ id: { type: 'integer' } });
    const req = { params: { id: 'abc' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateQuery: valid enum passes', () => {
    const { validateQuery } = require('../../src/middleware/validation');
    const middleware = validateQuery({ status: { enum: ['active', 'inactive'] } });
    const req = { query: { status: 'active' } };
    let nextCalled = false;
    middleware(req, {}, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('validateQuery: invalid enum returns 400', () => {
    const { validateQuery } = require('../../src/middleware/validation');
    const middleware = validateQuery({ status: { enum: ['active', 'inactive'] } });
    const req = { query: { status: 'banned' } };
    let status = 0;
    middleware(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

// ===== Upload Security (Task 2) =====
const { validateUpload } = require('../../src/middleware/security');

test('validateUpload: allowed jpg passes', () => {
    const mw = validateUpload;
    const req = { files: { img: [{ originalname: 'photo.jpg', mimetype: 'image/jpeg' }] } };
    let nextCalled = false;
    mw(req, {}, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('validateUpload: allowed png passes', () => {
    const req = { files: { img: [{ originalname: 'photo.png', mimetype: 'image/png' }] } };
    let nextCalled = false;
    validateUpload(req, {}, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('validateUpload: blocked exe returns 400', () => {
    const req = { files: { img: [{ originalname: 'malware.exe', mimetype: 'application/octet-stream' }] } };
    let status = 0;
    validateUpload(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateUpload: blocked php returns 400', () => {
    const req = { files: { img: [{ originalname: 'shell.php', mimetype: 'application/x-php' }] } };
    let status = 0;
    validateUpload(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateUpload: blocked js returns 400', () => {
    const req = { files: { img: [{ originalname: 'script.js', mimetype: 'application/javascript' }] } };
    let status = 0;
    validateUpload(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

test('validateUpload: blocked html returns 400', () => {
    const req = { files: { img: [{ originalname: 'page.html', mimetype: 'text/html' }] } };
    let status = 0;
    validateUpload(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 400);
});

// ===== Error Sanitization (Task 5) =====
const { errorHandler } = require('../../src/middleware/security');

test('errorHandler: production hides stack', () => {
    const oldEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const err = new Error('secret detail');
    let json = null;
    errorHandler(err, {}, { status: () => ({ json: (j) => { json = j; } }) }, () => {});
    assert.strictEqual(json.error, 'Internal Server Error');
    assert.strictEqual(json.stack, undefined);
    process.env.NODE_ENV = oldEnv;
});

test('errorHandler: development shows stack', () => {
    const oldEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const err = new Error('debug detail');
    let json = null;
    errorHandler(err, {}, { status: () => ({ json: (j) => { json = j; } }) }, () => {});
    assert.strictEqual(json.error, 'debug detail');
    assert.ok(json.stack);
    process.env.NODE_ENV = oldEnv;
});

// ===== Rate Limiting (Task 8) =====
const { rateLimit } = require('../../src/middleware/security');

test('rateLimit: within limit passes', () => {
    const mw = rateLimit({ windowMs: 60000, max: 5 });
    let nextCalled = false;
    mw({ ip: '1.1.1.1' }, {}, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true);
});

test('rateLimit: exceeding limit returns 429', () => {
    const mw = rateLimit({ windowMs: 60000, max: 2 });
    const req = { ip: '2.2.2.2' };
    mw(req, {}, () => {});
    mw(req, {}, () => {});
    let status = 0;
    mw(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => {});
    assert.strictEqual(status, 429);
});

// ===== Token Revocation (Task 7) =====
process.env.REDIS_DISABLED = 'true';
const { revokeToken, isTokenRevoked, checkRevoked } = require('../../src/middleware/security');

test('token revocation: revokeToken marks token revoked', async () => {
    await revokeToken('test-revoked-token');
    assert.strictEqual(await isTokenRevoked('test-revoked-token'), true);
});

test('token revocation: non-revoked token passes checkRevoked', async () => {
    const req = { headers: { authorization: 'Bearer valid-token' } };
    let nextCalled = false;
    await new Promise((resolve) => {
        checkRevoked(req, {}, () => { nextCalled = true; resolve(); });
    });
    assert.strictEqual(nextCalled, true);
});

test('token revocation: revoked token rejected with 401', async () => {
    await revokeToken('revoked-jwt');
    const req = { headers: { authorization: 'Bearer revoked-jwt' } };
    let status = 0;
    await new Promise((resolve) => {
        checkRevoked(req, { status: (s) => { status = s; return { json: () => {} }; } }, () => { resolve(); });
    });
    assert.strictEqual(status, 401);
});

// ===== Summary =====
console.log('\n' + '='.repeat(60));
console.log('📊 HTTP SECURITY TESTS SUMMARY');
console.log('='.repeat(60));
console.log(`Total: ${results.total} | Passed: ${results.passed} | Failed: ${results.failed}`);

process.exit(results.failed > 0 ? 1 : 0);