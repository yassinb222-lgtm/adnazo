const { db } = require("./db");
const crypto = require("crypto");

// ===== Device Management =====

function registerDevice(userId, deviceUuid, deviceName, platform, appVersion) {
    const existing = db.prepare(`SELECT * FROM mobile_devices WHERE device_uuid = ?`).get(deviceUuid);
    if (existing) {
        return db.prepare(`
            UPDATE mobile_devices
            SET user_id = ?, device_name = ?, platform = ?, app_version = ?, last_seen = CURRENT_TIMESTAMP
            WHERE device_uuid = ?
        `).run(userId, deviceName || null, platform || null, appVersion || null, deviceUuid);
    }
    return db.prepare(`
        INSERT INTO mobile_devices
        (user_id, device_uuid, device_name, platform, app_version, last_seen)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(userId, deviceUuid, deviceName || null, platform || null, appVersion || null);
}

function getDevice(deviceUuid) {
    return db.prepare(`SELECT * FROM mobile_devices WHERE device_uuid = ?`).get(deviceUuid);
}

function deactivateDevice(deviceUuid) {
    return db.prepare(`UPDATE mobile_devices SET last_seen = NULL WHERE device_uuid = ?`).run(deviceUuid);
}

// ===== Mobile Auth =====

function generateToken() {
    return crypto.randomBytes(32).toString('hex');
}

function createAuthTokens(userId, deviceId) {
    const accessToken = generateToken();
    const refreshToken = generateToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
        INSERT INTO mobile_auth_tokens (user_id, device_id, access_token, refresh_token, expires_at, is_active)
        VALUES (?, ?, ?, ?, ?, 1)
    `).run(userId, deviceId, accessToken, refreshToken, expiresAt);

    return { access_token: accessToken, refresh_token: refreshToken, expires_at: expiresAt };
}

function refreshAuthTokens(refreshToken) {
    const token = db.prepare(`SELECT * FROM mobile_auth_tokens WHERE refresh_token = ? AND is_active = 1`).get(refreshToken);
    if (!token) return null;

    const accessToken = generateToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
        UPDATE mobile_auth_tokens SET access_token = ?, expires_at = ? WHERE id = ?
    `).run(accessToken, expiresAt, token.id);

    return { access_token: accessToken, refresh_token: refreshToken, expires_at: expiresAt };
}

function logoutDevice(deviceId) {
    return db.prepare(`UPDATE mobile_auth_tokens SET is_active = 0 WHERE device_id = ?`).run(deviceId);
}

// ===== FCM Tokens =====

function saveFcmToken(userId, deviceId, fcmToken, platform) {
    const existing = db.prepare(`SELECT * FROM fcm_tokens WHERE fcm_token = ?`).get(fcmToken);
    if (existing) {
        return db.prepare(`
            UPDATE fcm_tokens SET user_id = ?, device_id = ?, platform = ?, is_active = 1 WHERE fcm_token = ?
        `).run(userId, deviceId || null, platform || null, fcmToken);
    }
    return db.prepare(`
        INSERT INTO fcm_tokens (user_id, device_id, fcm_token, platform, is_active)
        VALUES (?, ?, ?, ?, 1)
    `).run(userId, deviceId || null, fcmToken, platform || null);
}

function getFcmTokens(userId) {
    return db.prepare(`SELECT * FROM fcm_tokens WHERE user_id = ? AND is_active = 1`).all(userId);
}

// ===== Deep Links =====

function createDeepLink(targetType, targetId) {
    const linkCode = crypto.randomBytes(8).toString('hex');
    const url = `adsmarket://${targetType}/${targetId}?code=${linkCode}`;
    db.prepare(`
        INSERT INTO deep_links (link_code, target_type, target_id, url)
        VALUES (?, ?, ?, ?)
    `).run(linkCode, targetType, targetId, url);
    return { link_code: linkCode, target_type: targetType, target_id: targetId, url };
}

function getDeepLink(linkCode) {
    return db.prepare(`SELECT * FROM deep_links WHERE link_code = ?`).get(linkCode);
}

// ===== QR Codes =====

function generateQrCode(entityType, entityId) {
    const qrUrl = `https://adsmarket.ma/qr/${entityType}/${entityId}`;
    db.prepare(`
        INSERT INTO qr_codes (entity_type, entity_id, qr_url)
        VALUES (?, ?, ?)
    `).run(entityType, entityId, qrUrl);
    return { entity_type: entityType, entity_id: entityId, qr_url: qrUrl };
}

function getQrCode(id) {
    return db.prepare(`SELECT * FROM qr_codes WHERE id = ?`).get(id);
}

// ===== Mobile Analytics =====

function trackAnalytics(userId, deviceId, eventName, eventValue) {
    return db.prepare(`
        INSERT INTO mobile_analytics (user_id, device_id, event_name, event_value)
        VALUES (?, ?, ?, ?)
    `).run(userId || null, deviceId || null, eventName, eventValue || null);
}

function getAnalytics(userId) {
    return db.prepare(`SELECT * FROM mobile_analytics WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`).all(userId);
}

// ===== App Versions =====

function getAppVersion(platform) {
    return db.prepare(`SELECT * FROM app_versions WHERE platform = ?`).get(platform);
}

function updateAppVersion(platform, minVersion, latestVersion, updateUrl, isForceUpdate) {
    return db.prepare(`
        UPDATE app_versions
        SET min_version = ?, latest_version = ?, update_url = ?, is_force_update = ?
        WHERE platform = ?
    `).run(minVersion, latestVersion, updateUrl || null, isForceUpdate ? 1 : 0, platform);
}

// ===== Offline Sync =====

function saveOfflineCache(userId, cacheType, cacheData) {
    const existing = db.prepare(`SELECT * FROM offline_cache WHERE user_id = ? AND cache_type = ?`).get(userId, cacheType);
    if (existing) {
        return db.prepare(`
            UPDATE offline_cache SET cache_data = ?, last_synced_at = CURRENT_TIMESTAMP WHERE user_id = ? AND cache_type = ?
        `).run(JSON.stringify(cacheData), userId, cacheType);
    }
    return db.prepare(`
        INSERT INTO offline_cache (user_id, cache_type, cache_data, last_synced_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `).run(userId, cacheType, JSON.stringify(cacheData));
}

function getOfflineCache(userId) {
    const caches = db.prepare(`SELECT * FROM offline_cache WHERE user_id = ?`).all(userId);
    return caches.map(c => ({ ...c, cache_data: JSON.parse(c.cache_data || '[]') }));
}

// ===== Mobile Messages =====

function createMobileMessage(userId, messageType, title, body, data) {
    return db.prepare(`
        INSERT INTO mobile_messages (user_id, message_type, title, body, data, is_read)
        VALUES (?, ?, ?, ?, ?, 0)
    `).run(userId, messageType, title, body, data ? JSON.stringify(data) : null);
}

function getMobileMessages(userId) {
    return db.prepare(`SELECT * FROM mobile_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`).all(userId);
}

// ===== Mobile Config =====

function getMobileConfig() {
    const android = getAppVersion('android');
    const ios = getAppVersion('ios');
    return {
        android: android || { platform: 'android', min_version: '1.0.0', latest_version: '1.0.0', is_force_update: 0 },
        ios: ios || { platform: 'ios', min_version: '1.0.0', latest_version: '1.0.0', is_force_update: 0 },
        features: {
            push_notifications: true,
            deep_linking: true,
            qr_codes: true,
            offline_sync: true,
            mobile_messaging: true,
            force_update: true
        }
    };
}

module.exports = {
    registerDevice,
    getDevice,
    deactivateDevice,
    createAuthTokens,
    refreshAuthTokens,
    logoutDevice,
    saveFcmToken,
    getFcmTokens,
    createDeepLink,
    getDeepLink,
    generateQrCode,
    getQrCode,
    trackAnalytics,
    getAnalytics,
    getAppVersion,
    updateAppVersion,
    saveOfflineCache,
    getOfflineCache,
    createMobileMessage,
    getMobileMessages,
    getMobileConfig
};