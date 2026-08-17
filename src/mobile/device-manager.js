/**
 * Mobile Device Manager (Phase 14.4)
 *
 * Device registration, updates, revocation, and multi-device account support.
 */
const { db } = require('../../db');
const crypto = require('crypto');

const PLATFORMS = ['ios', 'android', 'web', 'unknown'];
const TABLE = 'mobile_devices_v2';

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ${TABLE} (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            device_id TEXT NOT NULL UNIQUE,
            platform TEXT NOT NULL,
            app_version TEXT,
            os_version TEXT,
            device_model TEXT,
            push_token TEXT,
            push_provider TEXT,
            is_active INTEGER DEFAULT 1,
            last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
            revoked_at DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_mobile_devices_v2_user_id ON ${TABLE}(user_id);
        CREATE INDEX IF NOT EXISTS idx_mobile_devices_v2_device_id ON ${TABLE}(device_id);
    `);
}

ensureSchema();

function generateDeviceId() {
    return crypto.randomBytes(16).toString('hex');
}

function normalizePlatform(platform) {
    const p = (platform || 'unknown').toLowerCase();
    return PLATFORMS.includes(p) ? p : 'unknown';
}

function registerDevice(userId, deviceData = {}) {
    if (!userId) throw new Error('userId is required');

    const deviceId = deviceData.deviceId || deviceData.device_id || generateDeviceId();
    const platform = normalizePlatform(deviceData.platform);

    const existing = db.prepare(`SELECT * FROM ${TABLE} WHERE device_id = ?`).get(deviceId);

    if (existing) {
        if (existing.revoked_at) {
            db.prepare(`
                UPDATE ${TABLE}
                SET user_id = ?, platform = ?, app_version = ?, os_version = ?,
                    device_model = ?, push_token = ?, push_provider = ?,
                    is_active = 1, revoked_at = NULL,
                    last_seen = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                WHERE device_id = ?
            `).run(
                userId, platform,
                deviceData.appVersion || deviceData.app_version || existing.app_version,
                deviceData.osVersion || deviceData.os_version || existing.os_version,
                deviceData.deviceModel || deviceData.device_model || existing.device_model,
                deviceData.pushToken || deviceData.push_token || existing.push_token,
                deviceData.pushProvider || deviceData.push_provider || existing.push_provider,
                deviceId
            );
        } else {
            db.prepare(`
                UPDATE ${TABLE}
                SET user_id = ?, platform = ?, app_version = ?, os_version = ?,
                    device_model = ?, push_token = COALESCE(?, push_token),
                    push_provider = COALESCE(?, push_provider),
                    last_seen = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                WHERE device_id = ?
            `).run(
                userId, platform,
                deviceData.appVersion || deviceData.app_version,
                deviceData.osVersion || deviceData.os_version,
                deviceData.deviceModel || deviceData.device_model,
                deviceData.pushToken || deviceData.push_token || null,
                deviceData.pushProvider || deviceData.push_provider || null,
                deviceId
            );
        }
        return getDevice(deviceId);
    }

    db.prepare(`
        INSERT INTO ${TABLE}
            (user_id, device_id, platform, app_version, os_version, device_model, push_token, push_provider)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        userId, deviceId, platform,
        deviceData.appVersion || deviceData.app_version || null,
        deviceData.osVersion || deviceData.os_version || null,
        deviceData.deviceModel || deviceData.device_model || null,
        deviceData.pushToken || deviceData.push_token || null,
        deviceData.pushProvider || deviceData.push_provider || null
    );

    return getDevice(deviceId);
}

function updateDevice(deviceId, updates = {}) {
    const device = getDevice(deviceId);
    if (!device) return null;
    if (device.revoked_at) throw new Error('Device has been revoked');

    db.prepare(`
        UPDATE ${TABLE}
        SET app_version = COALESCE(?, app_version),
            os_version = COALESCE(?, os_version),
            device_model = COALESCE(?, device_model),
            push_token = COALESCE(?, push_token),
            push_provider = COALESCE(?, push_provider),
            platform = COALESCE(?, platform),
            last_seen = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE device_id = ?
    `).run(
        updates.appVersion || updates.app_version || null,
        updates.osVersion || updates.os_version || null,
        updates.deviceModel || updates.device_model || null,
        updates.pushToken || updates.push_token || null,
        updates.pushProvider || updates.push_provider || null,
        updates.platform ? normalizePlatform(updates.platform) : null,
        deviceId
    );

    return getDevice(deviceId);
}

function revokeDevice(deviceId, userId = null) {
    const device = getDevice(deviceId);
    if (!device) return null;
    if (userId != null && Number(device.userId) !== Number(userId)) {
        throw new Error('Device does not belong to user');
    }

    db.prepare(`
        UPDATE ${TABLE}
        SET is_active = 0, revoked_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE device_id = ?
    `).run(deviceId);

    return getDevice(deviceId);
}

function getDevice(deviceId) {
    const row = db.prepare(`SELECT * FROM ${TABLE} WHERE device_id = ?`).get(deviceId);
    return row ? formatDevice(row) : null;
}

function getUserDevices(userId, includeRevoked = false) {
    const sql = includeRevoked
        ? `SELECT * FROM ${TABLE} WHERE user_id = ? ORDER BY last_seen DESC`
        : `SELECT * FROM ${TABLE} WHERE user_id = ? AND is_active = 1 AND revoked_at IS NULL ORDER BY last_seen DESC`;
    return db.prepare(sql).all(userId).map(formatDevice);
}

function touchDevice(deviceId) {
    db.prepare(`UPDATE ${TABLE} SET last_seen = CURRENT_TIMESTAMP WHERE device_id = ?`).run(deviceId);
}

function formatDevice(row) {
    return {
        id: row.id,
        userId: row.user_id,
        deviceId: row.device_id,
        platform: row.platform,
        appVersion: row.app_version,
        osVersion: row.os_version,
        deviceModel: row.device_model,
        pushToken: row.push_token,
        pushProvider: row.push_provider,
        isActive: row.is_active === 1,
        lastSeen: row.last_seen,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

function countActiveDevices(userId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM ${TABLE} WHERE user_id = ? AND is_active = 1 AND revoked_at IS NULL`
    ).get(userId).c;
}

module.exports = {
    PLATFORMS,
    TABLE,
    ensureSchema,
    generateDeviceId,
    normalizePlatform,
    registerDevice,
    updateDevice,
    revokeDevice,
    getDevice,
    getUserDevices,
    touchDevice,
    formatDevice,
    countActiveDevices
};
