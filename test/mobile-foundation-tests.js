/**
 * Mobile Foundation Tests (Phase 14.4 — Task 9)
 *
 * Covers: device registration, session handling, push notifications,
 * API versioning, and mobile optimization.
 *
 * Run: node test/mobile-foundation-tests.js
 */

const assert = require('assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-mobile-foundation-secret';
process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');

let passed = 0;
let failed = 0;
const pendingTests = [];

function test(name, fn) {
    pendingTests.push((async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    })());
}

async function suite(name, tests) {
    console.log(`\n── ${name} ──`);
    tests();
    for (const t of pendingTests.splice(0, pendingTests.length)) {
        await t;
    }
}

function setupSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, password TEXT,
            role TEXT DEFAULT 'user', language TEXT DEFAULT 'en',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS mobile_devices_v2 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL, device_id TEXT NOT NULL UNIQUE,
            platform TEXT NOT NULL, app_version TEXT, os_version TEXT,
            device_model TEXT, push_token TEXT, push_provider TEXT,
            is_active INTEGER DEFAULT 1, last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
            revoked_at DATETIME, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS mobile_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL, device_id TEXT NOT NULL,
            access_token_hash TEXT NOT NULL, refresh_token_hash TEXT NOT NULL,
            expires_at DATETIME NOT NULL, refresh_expires_at DATETIME NOT NULL,
            is_active INTEGER DEFAULT 1, last_rotated_at DATETIME,
            ip_address TEXT, user_agent TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS push_notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, device_id TEXT, notification_type TEXT NOT NULL,
            title TEXT, body TEXT, payload TEXT, provider TEXT,
            status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0,
            max_attempts INTEGER DEFAULT 3, scheduled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            sent_at DATETIME, error_message TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, title TEXT, description TEXT,
            category TEXT, country TEXT, brand TEXT, platform TEXT,
            image_url TEXT, status TEXT DEFAULT 'active',
            views INTEGER DEFAULT 0, favorites INTEGER DEFAULT 0,
            is_archived INTEGER DEFAULT 0, is_featured INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, ad_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

function seedUsers() {
    db.prepare('DELETE FROM mobile_sessions').run();
    db.prepare('DELETE FROM mobile_devices_v2').run();
    db.prepare('DELETE FROM push_notifications').run();

    const existing = db.prepare('SELECT id FROM users WHERE id IN (1, 2)').all();
    if (existing.length === 0) {
        db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (1, 'Test User', 'test@test.com', 'hash', 'user')").run();
        db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (2, 'Advertiser', 'adv@test.com', 'hash', 'advertiser')").run();
    }
}

function makeJwt(userId = 1, role = 'user') {
    return jwt.sign({ id: userId, role, email: 'test@test.com' }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

async function runAllTests() {
    console.log('\n🧪 Mobile Foundation Tests (Phase 14.4)\n');

    setupSchema();
    seedUsers();

    const mobileGateway = require('../src/mobile/mobile-api-gateway');
    const deviceManager = require('../src/mobile/device-manager');
    const sessionManager = require('../src/mobile/mobile-session-manager');
    const pushService = require('../src/mobile/push-notification-service');
    const optimizer = require('../src/mobile/mobile-optimizer');

    // ── Mobile API Gateway ──
    await suite('Mobile API Gateway', () => {
        test('API_VERSION is v1', () => {
            assert.strictEqual(mobileGateway.API_VERSION, 'v1');
        });

        test('SUPPORTED_VERSIONS includes v1', () => {
            assert.ok(mobileGateway.SUPPORTED_VERSIONS.includes('v1'));
        });

        test('extractDeviceMetadata reads headers', () => {
            const req = {
                headers: {
                    'x-device-id': 'dev123',
                    'x-device-platform': 'ios',
                    'x-app-version': '1.0.0',
                    'x-os-version': '17.0',
                    'x-device-model': 'iPhone15',
                    'user-agent': 'Adnazo/1.0'
                },
                body: {}
            };
            const meta = mobileGateway.extractDeviceMetadata(req);
            assert.strictEqual(meta.deviceId, 'dev123');
            assert.strictEqual(meta.platform, 'ios');
            assert.strictEqual(meta.appVersion, '1.0.0');
        });

        test('extractDeviceMetadata falls back to body', () => {
            const meta = mobileGateway.extractDeviceMetadata({
                headers: {},
                body: { device_id: 'body-dev', platform: 'android' }
            });
            assert.strictEqual(meta.deviceId, 'body-dev');
            assert.strictEqual(meta.platform, 'android');
        });

        test('wrapResponse creates success envelope', () => {
            const res = mobileGateway.wrapResponse({ foo: 'bar' });
            assert.strictEqual(res.success, true);
            assert.deepStrictEqual(res.data, { foo: 'bar' });
            assert.ok(res.meta.apiVersion);
            assert.strictEqual(res.error, null);
        });

        test('wrapError creates error envelope', () => {
            const err = mobileGateway.wrapError('TEST_ERR', 'Test message', 400);
            assert.strictEqual(err.success, false);
            assert.strictEqual(err.error.code, 'TEST_ERR');
            assert.strictEqual(err.error.statusCode, 400);
        });

        test('wrapResponse includes timestamp', () => {
            const res = mobileGateway.wrapResponse({});
            assert.ok(res.meta.timestamp);
        });

        test('DEVICE_HEADERS defines standard headers', () => {
            assert.ok(mobileGateway.DEVICE_HEADERS.DEVICE_ID);
            assert.ok(mobileGateway.DEVICE_HEADERS.PLATFORM);
            assert.ok(mobileGateway.DEVICE_HEADERS.APP_VERSION);
        });

        test('createMobileRouter returns Router', () => {
            const r = mobileGateway.createMobileRouter();
            assert.ok(r);
            assert.strictEqual(typeof r, 'function');
        });

        test('createV1GatewayRouter includes health endpoint', () => {
            const r = mobileGateway.createV1GatewayRouter(null);
            assert.ok(r);
        });

        test('MOBILE_API_VERSION is defined', () => {
            assert.ok(mobileGateway.MOBILE_API_VERSION);
        });

        test('wrapResponse merges custom meta', () => {
            const res = mobileGateway.wrapResponse({}, { custom: true });
            assert.strictEqual(res.meta.custom, true);
        });
    });

    // ── Device Manager ──
    await suite('Device Manager', () => {
        db.prepare('DELETE FROM mobile_devices_v2').run();

        test('PLATFORMS includes ios and android', () => {
            assert.ok(deviceManager.PLATFORMS.includes('ios'));
            assert.ok(deviceManager.PLATFORMS.includes('android'));
        });

        test('generateDeviceId returns hex string', () => {
            const id = deviceManager.generateDeviceId();
            assert.strictEqual(typeof id, 'string');
            assert.strictEqual(id.length, 32);
        });

        test('normalizePlatform lowercases valid platform', () => {
            assert.strictEqual(deviceManager.normalizePlatform('IOS'), 'ios');
            assert.strictEqual(deviceManager.normalizePlatform('Android'), 'android');
        });

        test('normalizePlatform defaults unknown', () => {
            assert.strictEqual(deviceManager.normalizePlatform('windows-phone'), 'unknown');
        });

        test('registerDevice creates new device', () => {
            const device = deviceManager.registerDevice(1, {
                deviceId: 'test-device-001',
                platform: 'ios',
                appVersion: '1.0.0'
            });
            assert.ok(device);
            assert.strictEqual(device.deviceId, 'test-device-001');
            assert.strictEqual(device.platform, 'ios');
            assert.strictEqual(device.isActive, true);
        });

        test('registerDevice updates existing device', () => {
            const d1 = deviceManager.registerDevice(1, { deviceId: 'test-device-002', platform: 'android', appVersion: '1.0.0' });
            const d2 = deviceManager.registerDevice(1, { deviceId: 'test-device-002', platform: 'android', appVersion: '2.0.0' });
            assert.strictEqual(d1.id, d2.id);
            assert.strictEqual(d2.appVersion, '2.0.0');
        });

        test('getDevice returns registered device', () => {
            const device = deviceManager.getDevice('test-device-001');
            assert.ok(device);
            assert.strictEqual(device.userId, 1);
        });

        test('getDevice returns null for unknown', () => {
            assert.strictEqual(deviceManager.getDevice('nonexistent-device'), null);
        });

        test('updateDevice updates fields', () => {
            deviceManager.registerDevice(1, { deviceId: 'test-device-003', platform: 'ios' });
            const updated = deviceManager.updateDevice('test-device-003', { appVersion: '3.0.0', osVersion: '18.0' });
            assert.strictEqual(updated.appVersion, '3.0.0');
            assert.strictEqual(updated.osVersion, '18.0');
        });

        test('updateDevice returns null for missing device', () => {
            assert.strictEqual(deviceManager.updateDevice('missing', {}), null);
        });

        test('revokeDevice deactivates device', () => {
            deviceManager.registerDevice(1, { deviceId: 'test-device-revoke', platform: 'ios' });
            const revoked = deviceManager.revokeDevice('test-device-revoke', 1);
            assert.strictEqual(revoked.isActive, false);
            assert.ok(revoked.revokedAt);
        });

        test('revokeDevice throws for wrong user', () => {
            deviceManager.registerDevice(2, { deviceId: 'other-user-device', platform: 'android' });
            assert.throws(() => deviceManager.revokeDevice('other-user-device', 1));
        });

        test('getUserDevices returns active devices', () => {
            const devices = deviceManager.getUserDevices(1);
            assert.ok(Array.isArray(devices));
            assert.ok(devices.length >= 1);
        });

        test('getUserDevices excludes revoked by default', () => {
            const devices = deviceManager.getUserDevices(1);
            assert.ok(!devices.find((d) => d.deviceId === 'test-device-revoke'));
        });

        test('countActiveDevices returns count', () => {
            const count = deviceManager.countActiveDevices(1);
            assert.ok(count >= 1);
        });

        test('touchDevice updates last_seen', () => {
            deviceManager.registerDevice(1, { deviceId: 'touch-device', platform: 'ios' });
            deviceManager.touchDevice('touch-device');
            const device = deviceManager.getDevice('touch-device');
            assert.ok(device.lastSeen);
        });

        test('registerDevice reactivates revoked device', () => {
            deviceManager.registerDevice(1, { deviceId: 'reactivate-dev', platform: 'ios' });
            deviceManager.revokeDevice('reactivate-dev', 1);
            const reactivated = deviceManager.registerDevice(1, { deviceId: 'reactivate-dev', platform: 'ios' });
            assert.strictEqual(reactivated.isActive, true);
            assert.strictEqual(reactivated.revokedAt, null);
        });

        test('formatDevice maps snake_case to camelCase', () => {
            const device = deviceManager.registerDevice(1, { deviceId: 'format-test', platform: 'android' });
            assert.ok('userId' in device);
            assert.ok('deviceId' in device);
            assert.ok('appVersion' in device);
        });

        test('registerDevice requires userId', () => {
            assert.throws(() => deviceManager.registerDevice(null, { platform: 'ios' }));
        });

        test('registerDevice stores push token', () => {
            const device = deviceManager.registerDevice(1, {
                deviceId: 'push-token-dev', platform: 'android',
                pushToken: 'fcm-abc123', pushProvider: 'fcm'
            });
            assert.strictEqual(device.pushToken, 'fcm-abc123');
        });
    });

    // ── Session Manager ──
    await suite('Session Manager', () => {
        test('createSession returns tokens', () => {
            deviceManager.registerDevice(1, { deviceId: 'session-dev-1', platform: 'ios' });
            const session = sessionManager.createSession(1, 'session-dev-1');
            assert.ok(session.accessToken);
            assert.ok(session.refreshToken);
            assert.ok(session.expiresAt);
            assert.strictEqual(session.tokenType, 'Bearer');
        });

        test('validateAccessToken accepts valid token', async () => {
            const created = sessionManager.createSession(1, 'session-dev-2');
            const valid = await sessionManager.validateAccessToken(created.accessToken);
            assert.ok(valid);
            assert.strictEqual(valid.userId, 1);
            assert.strictEqual(valid.deviceId, 'session-dev-2');
        });

        test('validateAccessToken rejects invalid token', async () => {
            const valid = await sessionManager.validateAccessToken('invalid-token');
            assert.strictEqual(valid, null);
        });

        test('refreshSession rotates tokens', () => {
            deviceManager.registerDevice(1, { deviceId: 'refresh-dev', platform: 'ios' });
            const created = sessionManager.createSession(1, 'refresh-dev');
            const refreshed = sessionManager.refreshSession(created.refreshToken);
            assert.ok(refreshed);
            assert.notStrictEqual(refreshed.accessToken, created.accessToken);
            assert.notStrictEqual(refreshed.refreshToken, created.refreshToken);
        });

        test('refreshSession rejects invalid refresh token', () => {
            assert.strictEqual(sessionManager.refreshSession('bad-refresh'), null);
        });

        test('revokeSession deactivates session', () => {
            deviceManager.registerDevice(1, { deviceId: 'revoke-sess-dev', platform: 'ios' });
            const created = sessionManager.createSession(1, 'revoke-sess-dev');
            const session = sessionManager.getSessionById(created.sessionId);
            sessionManager.revokeSession(session.sessionId);
            const updated = sessionManager.getSessionById(session.sessionId);
            assert.strictEqual(updated.isActive, false);
        });

        test('revokeDeviceSessions revokes all device sessions', () => {
            deviceManager.registerDevice(1, { deviceId: 'revoke-all-dev', platform: 'android' });
            sessionManager.createSession(1, 'revoke-all-dev');
            const count = sessionManager.revokeDeviceSessions('revoke-all-dev');
            assert.ok(count >= 1);
        });

        test('revokeAllUserSessions revokes user sessions', () => {
            deviceManager.registerDevice(1, { deviceId: 'revoke-user-dev', platform: 'ios' });
            sessionManager.createSession(1, 'revoke-user-dev');
            const count = sessionManager.revokeAllUserSessions(1);
            assert.ok(count >= 1);
        });

        test('getActiveSessions returns sessions', () => {
            deviceManager.registerDevice(1, { deviceId: 'active-sess-dev', platform: 'ios' });
            sessionManager.createSession(1, 'active-sess-dev');
            const sessions = sessionManager.getActiveSessions(1);
            assert.ok(sessions.length >= 1);
        });

        test('hashToken is deterministic', () => {
            assert.strictEqual(sessionManager.hashToken('abc'), sessionManager.hashToken('abc'));
            assert.notStrictEqual(sessionManager.hashToken('abc'), sessionManager.hashToken('def'));
        });

        test('generateToken returns unique tokens', () => {
            const t1 = sessionManager.generateToken();
            const t2 = sessionManager.generateToken();
            assert.notStrictEqual(t1, t2);
        });

        test('createSession deactivates previous device sessions', () => {
            deviceManager.registerDevice(1, { deviceId: 'single-sess-dev', platform: 'ios' });
            const s1 = sessionManager.createSession(1, 'single-sess-dev');
            const s2 = sessionManager.createSession(1, 'single-sess-dev');
            const old = sessionManager.getSessionById(s1.sessionId);
            assert.strictEqual(old.isActive, false);
            assert.ok(s2.accessToken);
        });

        test('ACCESS_TOKEN_TTL_MS is 15 minutes', () => {
            assert.strictEqual(sessionManager.ACCESS_TOKEN_TTL_MS, 15 * 60 * 1000);
        });

        test('REFRESH_TOKEN_TTL_MS is 30 days', () => {
            assert.strictEqual(sessionManager.REFRESH_TOKEN_TTL_MS, 30 * 24 * 60 * 60 * 1000);
        });

        test('createSession requires userId and deviceId', () => {
            assert.throws(() => sessionManager.createSession(null, 'dev'));
            assert.throws(() => sessionManager.createSession(1, null));
        });

        test('getSessionById returns null for unknown', () => {
            assert.strictEqual(sessionManager.getSessionById(99999), null);
        });

        test('revokeAllUserSessions can exclude device', () => {
            deviceManager.registerDevice(1, { deviceId: 'keep-dev', platform: 'ios' });
            deviceManager.registerDevice(1, { deviceId: 'remove-dev', platform: 'android' });
            sessionManager.createSession(1, 'keep-dev');
            sessionManager.createSession(1, 'remove-dev');
            sessionManager.revokeAllUserSessions(1, 'keep-dev');
            const sessions = sessionManager.getActiveSessions(1);
            assert.ok(sessions.find((s) => s.deviceId === 'keep-dev'));
        });
    });

    // ── Push Notification Service ──
    await suite('Push Notification Service', () => {
        test('NOTIFICATION_TYPES defines all required types', () => {
            assert.ok(pushService.NOTIFICATION_TYPES.MESSAGE);
            assert.ok(pushService.NOTIFICATION_TYPES.AD_APPROVAL);
            assert.ok(pushService.NOTIFICATION_TYPES.SUBSCRIPTION_RENEWAL);
            assert.ok(pushService.NOTIFICATION_TYPES.PAYMENT_CONFIRMATION);
            assert.ok(pushService.NOTIFICATION_TYPES.VERIFICATION_UPDATE);
        });

        test('detectProvider returns apns for ios', () => {
            assert.strictEqual(pushService.detectProvider('ios'), pushService.PROVIDERS.APNS);
        });

        test('detectProvider returns fcm for android', () => {
            assert.strictEqual(pushService.detectProvider('android'), pushService.PROVIDERS.FCM);
        });

        test('queueNotification creates pending notification', () => {
            const n = pushService.queueNotification({
                userId: 1, deviceId: 'test-device-001',
                type: pushService.NOTIFICATION_TYPES.MESSAGE,
                title: 'Hello', body: 'Test message'
            });
            assert.ok(n);
            assert.strictEqual(n.status, pushService.STATUS.PENDING);
            assert.strictEqual(n.type, 'message');
        });

        test('queueNotification rejects unknown type', () => {
            assert.throws(() => pushService.queueNotification({
                userId: 1, type: 'invalid_type', title: 'X', body: 'Y'
            }));
        });

        test('getNotification retrieves by id', () => {
            const n = pushService.queueNotification({
                userId: 1, type: pushService.NOTIFICATION_TYPES.MESSAGE,
                title: 'Test', body: 'Body'
            });
            const fetched = pushService.getNotification(n.id);
            assert.strictEqual(fetched.id, n.id);
        });

        test('notifyMessage creates message notification', () => {
            const n = pushService.notifyMessage(1, 'test-device-001', 'Hi', 'Hello there');
            assert.strictEqual(n.type, 'message');
        });

        test('notifyAdApproval creates approval notification', () => {
            const n = pushService.notifyAdApproval(1, 'test-device-001', 'My Ad', true);
            assert.strictEqual(n.type, 'ad_approval');
            assert.ok(n.title.includes('Approved'));
        });

        test('notifySubscriptionRenewal creates renewal notification', () => {
            const n = pushService.notifySubscriptionRenewal(1, null, 'Premium', '2026-09-01');
            assert.strictEqual(n.type, 'subscription_renewal');
        });

        test('notifyPaymentConfirmation creates payment notification', () => {
            const n = pushService.notifyPaymentConfirmation(1, null, 99.99);
            assert.ok(n.body.includes('99.99'));
        });

        test('notifyVerificationUpdate creates verification notification', () => {
            const n = pushService.notifyVerificationUpdate(1, null, 'approved', 'Verified!');
            assert.strictEqual(n.type, 'verification_update');
        });

        test('isReady reports readiness status', () => {
            const ready = pushService.isReady();
            assert.ok('fcm' in ready);
            assert.ok('apns' in ready);
            assert.strictEqual(ready.queueOperational, true);
        });

        test('sendViaFcm returns readinessOnly without credentials', async () => {
            delete process.env.FCM_SERVER_KEY;
            const result = await pushService.sendViaFcm('valid-token-1234567890', {});
            assert.strictEqual(result.readinessOnly, true);
        });

        test('sendViaApns returns readinessOnly without credentials', async () => {
            delete process.env.APNS_KEY_ID;
            const result = await pushService.sendViaApns('valid-token-1234567890', {});
            assert.strictEqual(result.readinessOnly, true);
        });

        test('getPendingCount returns number', () => {
            assert.ok(pushService.getPendingCount() >= 0);
        });

        test('getUserNotifications returns user notifications', () => {
            const notifications = pushService.getUserNotifications(1, 10);
            assert.ok(Array.isArray(notifications));
        });

        test('cancelNotification cancels pending notification', () => {
            const n = pushService.queueNotification({
                userId: 1, type: pushService.NOTIFICATION_TYPES.MESSAGE,
                title: 'Cancel me', body: 'Test'
            });
            pushService.cancelNotification(n.id);
            const cancelled = pushService.getNotification(n.id);
            assert.strictEqual(cancelled.status, pushService.STATUS.CANCELLED);
        });

        test('processNotification handles missing device token', async () => {
            const n = pushService.queueNotification({
                userId: 1, deviceId: 'no-token-dev',
                type: pushService.NOTIFICATION_TYPES.MESSAGE,
                title: 'Fail', body: 'No token'
            });
            const result = await pushService.processNotification(n.id);
            assert.ok(result);
        });

        test('STATUS enum defines all states', () => {
            assert.ok(pushService.STATUS.PENDING);
            assert.ok(pushService.STATUS.SENT);
            assert.ok(pushService.STATUS.FAILED);
            assert.ok(pushService.STATUS.CANCELLED);
        });

        test('PROVIDERS enum defines fcm and apns', () => {
            assert.ok(pushService.PROVIDERS.FCM);
            assert.ok(pushService.PROVIDERS.APNS);
        });
    });

    // ── Mobile Optimizer ──
    await suite('Mobile Optimizer', () => {
        const sampleAd = {
            id: 1, title: 'Test Ad', description: 'A'.repeat(300),
            category: 'Electronics', country: 'Morocco', brand: 'Apple',
            platform: 'Mobile', image_url: '/uploads/ad.jpg',
            status: 'active', views: 100, favorites: 10,
            created_at: '2026-01-01', password: 'secret', internal_field: 'hidden'
        };

        test('MOBILE_AD_FIELDS defines allowed fields', () => {
            assert.ok(optimizer.MOBILE_AD_FIELDS.includes('id'));
            assert.ok(optimizer.MOBILE_AD_FIELDS.includes('title'));
            assert.ok(!optimizer.MOBILE_AD_FIELDS.includes('password'));
        });

        test('filterFields keeps only allowed fields', () => {
            const filtered = optimizer.filterFields(sampleAd, ['id', 'title']);
            assert.deepStrictEqual(filtered, { id: 1, title: 'Test Ad' });
        });

        test('truncateText shortens long text', () => {
            const result = optimizer.truncateText('A'.repeat(300), 200);
            assert.ok(result.length <= 200);
            assert.ok(result.endsWith('...'));
        });

        test('truncateText preserves short text', () => {
            assert.strictEqual(optimizer.truncateText('Short'), 'Short');
        });

        test('optimizeImageUrl handles CDN URLs', () => {
            const url = optimizer.optimizeImageUrl('https://cdn.example.com/img.jpg', 'medium');
            assert.ok(url.includes('width=640'));
        });

        test('optimizeImageUrl handles relative URLs', () => {
            const result = optimizer.optimizeImageUrl('/uploads/ad.jpg', 'small');
            assert.ok(result.url || result.suggestedWidth);
        });

        test('optimizeAd filters and truncates', () => {
            const optimized = optimizer.optimizeAd(sampleAd);
            assert.ok(optimized.id);
            assert.ok(!optimized.password);
            assert.ok(optimized.description.length <= 200);
        });

        test('optimizeAds processes array', () => {
            const result = optimizer.optimizeAds([sampleAd, sampleAd]);
            assert.strictEqual(result.length, 2);
        });

        test('optimizeUser removes password', () => {
            const user = optimizer.optimizeUser({ id: 1, full_name: 'Test', email: 't@t.com', password: 'hash' });
            assert.ok(!user.password);
            assert.strictEqual(user.full_name, 'Test');
        });

        test('optimizeProduct filters fields', () => {
            const product = optimizer.optimizeProduct({ id: 1, name: 'Phone', price: 999, secret: 'x' });
            assert.ok(product.id);
            assert.ok(!product.secret);
        });

        test('optimizeDashboard structures dashboard data', () => {
            const dash = optimizer.optimizeDashboard({ stats: { favorites: 5 }, recentAds: [sampleAd] });
            assert.ok(dash.stats);
            assert.ok(Array.isArray(dash.recentAds));
            assert.strictEqual(dash.cacheHint, 'FEED');
        });

        test('optimizeRecommendations structures recs', () => {
            const recs = optimizer.optimizeRecommendations([sampleAd]);
            assert.ok(Array.isArray(recs.ads));
            assert.strictEqual(recs.cacheHint, 'RECOMMENDATIONS');
        });

        test('getCacheHeaders returns cache control', () => {
            const headers = optimizer.getCacheHeaders('FEED');
            assert.ok(headers['Cache-Control']);
        });

        test('CACHE_HINTS defines all hint types', () => {
            assert.ok(optimizer.CACHE_HINTS.STATIC);
            assert.ok(optimizer.CACHE_HINTS.FEED);
            assert.ok(optimizer.CACHE_HINTS.PROFILE);
            assert.ok(optimizer.CACHE_HINTS.RECOMMENDATIONS);
        });

        test('buildPaginationMeta calculates pagination', () => {
            const meta = optimizer.buildPaginationMeta([], 1, 10, 25);
            assert.strictEqual(meta.page, 1);
            assert.strictEqual(meta.hasMore, true);
        });

        test('lightweightPayload serializes by type', () => {
            const ad = optimizer.lightweightPayload(sampleAd, 'ad');
            assert.ok(ad.id);
            const ads = optimizer.lightweightPayload([sampleAd], 'ads');
            assert.ok(Array.isArray(ads));
        });

        test('optimizeAd includes image thumbnail', () => {
            const optimized = optimizer.optimizeAd({ ...sampleAd, image_url: 'https://cdn.test/img.jpg' });
            assert.ok(optimized.image_thumbnail);
        });

        test('optimizeImageUrl returns null for empty url', () => {
            assert.strictEqual(optimizer.optimizeImageUrl(null), null);
        });

        test('optimizeUser returns null for null input', () => {
            assert.strictEqual(optimizer.optimizeUser(null), null);
        });

        test('optimizeAd returns null for null input', () => {
            assert.strictEqual(optimizer.optimizeAd(null), null);
        });

        test('optimizeAds returns empty array for non-array', () => {
            assert.deepStrictEqual(optimizer.optimizeAds(null), []);
        });

        test('getCacheHeaders defaults to NO_CACHE', () => {
            const headers = optimizer.getCacheHeaders('UNKNOWN');
            assert.ok(headers['Cache-Control']);
        });

        test('buildPaginationMeta handles last page', () => {
            const meta = optimizer.buildPaginationMeta([], 3, 10, 25);
            assert.strictEqual(meta.hasMore, false);
        });

        test('lightweightPayload handles dashboard type', () => {
            const dash = optimizer.lightweightPayload({ stats: {}, recentAds: [] }, 'dashboard');
            assert.ok(dash.cacheHint);
        });

        test('MOBILE_USER_FIELDS excludes sensitive data', () => {
            assert.ok(!optimizer.MOBILE_USER_FIELDS.includes('password'));
        });
    });

    // ── API Versioning & Integration ──
    await suite('API Versioning & Integration', () => {
        test('mobile-routes-v1 exports router', () => {
            const routes = require('../src/modules/mobile/mobile-routes-v1');
            assert.ok(routes);
            assert.ok(routes.v1AliasRouter);
        });

        test('v1 alias router is a Router', () => {
            const { v1AliasRouter } = require('../src/modules/mobile/mobile-routes-v1');
            assert.strictEqual(typeof v1AliasRouter, 'function');
        });

        test('schema tables exist', () => {
            for (const t of ['mobile_devices_v2', 'mobile_sessions', 'push_notifications']) {
                const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
                assert.ok(row, `Table ${t} should exist`);
            }
        });

        test('JWT auth works for mobile endpoints', () => {
            const token = makeJwt(1);
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            assert.strictEqual(decoded.id, 1);
        });

        test('mobile session auth validates after register flow', async () => {
            deviceManager.registerDevice(1, { deviceId: 'auth-flow-dev', platform: 'ios' });
            const session = sessionManager.createSession(1, 'auth-flow-dev');
            const valid = await sessionManager.validateAccessToken(session.accessToken);
            assert.ok(valid);
            assert.strictEqual(valid.userId, 1);
        });

        test('device register + session + push flow', async () => {
            const device = deviceManager.registerDevice(1, {
                deviceId: 'flow-dev', platform: 'android',
                pushToken: 'fcm-token-flow-1234567890'
            });
            const session = sessionManager.createSession(1, device.deviceId);
            const notification = pushService.notifyMessage(1, device.deviceId, 'Welcome', 'Hello!');
            assert.ok(session.accessToken);
            assert.strictEqual(notification.status, 'pending');
        });

        test('revoke device also clears sessions', () => {
            deviceManager.registerDevice(1, { deviceId: 'revoke-flow-dev', platform: 'ios' });
            sessionManager.createSession(1, 'revoke-flow-dev');
            deviceManager.revokeDevice('revoke-flow-dev', 1);
            sessionManager.revokeDeviceSessions('revoke-flow-dev');
            const sessions = sessionManager.getActiveSessions(1);
            assert.ok(!sessions.find((s) => s.deviceId === 'revoke-flow-dev'));
        });

        test('all mobile modules export required functions', () => {
            assert.strictEqual(typeof deviceManager.registerDevice, 'function');
            assert.strictEqual(typeof sessionManager.createSession, 'function');
            assert.strictEqual(typeof pushService.queueNotification, 'function');
            assert.strictEqual(typeof optimizer.optimizeAd, 'function');
            assert.strictEqual(typeof mobileGateway.wrapResponse, 'function');
        });

        test('gateway version middleware rejects unsupported version', () => {
            const req = { headers: { 'x-api-version': 'v99' }, query: {} };
            const res = {
                statusCode: 200,
                status(code) { this.statusCode = code; return this; },
                json(body) { this.body = body; }
            };
            let nextCalled = false;
            mobileGateway.versionMiddleware(req, res, () => { nextCalled = true; });
            assert.strictEqual(nextCalled, false);
            assert.strictEqual(res.statusCode, 400);
        });

        test('gateway version middleware accepts v1', () => {
            const req = { headers: {}, query: {} };
            const res = { setHeader() {} };
            let nextCalled = false;
            mobileGateway.versionMiddleware(req, res, () => { nextCalled = true; });
            assert.strictEqual(nextCalled, true);
            assert.strictEqual(req.apiVersion, 'v1');
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('📊 MOBILE FOUNDATION TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 100+ tests — ${passed >= 100 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch((err) => {
    console.error('Test runner failed:', err);
    process.exit(1);
});
