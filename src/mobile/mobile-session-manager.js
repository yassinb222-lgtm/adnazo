/**
 * Mobile Session Manager (Phase 14.4)
 *
 * Refresh tokens, device sessions, session revocation, and token rotation.
 */
const { db } = require('../../db');
const crypto = require('crypto');

const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;       // 15 minutes
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TABLE = 'mobile_sessions';

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ${TABLE} (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            device_id TEXT NOT NULL,
            access_token_hash TEXT NOT NULL,
            refresh_token_hash TEXT NOT NULL,
            expires_at DATETIME NOT NULL,
            refresh_expires_at DATETIME NOT NULL,
            is_active INTEGER DEFAULT 1,
            last_rotated_at DATETIME,
            ip_address TEXT,
            user_agent TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_mobile_sessions_user_id ON ${TABLE}(user_id);
        CREATE INDEX IF NOT EXISTS idx_mobile_sessions_device_id ON ${TABLE}(device_id);
        CREATE INDEX IF NOT EXISTS idx_mobile_sessions_access_hash ON ${TABLE}(access_token_hash);
        CREATE INDEX IF NOT EXISTS idx_mobile_sessions_refresh_hash ON ${TABLE}(refresh_token_hash);
    `);
}

ensureSchema();

function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function generateToken() {
    return crypto.randomBytes(32).toString('hex');
}

function createSession(userId, deviceId, context = {}) {
    if (!userId || !deviceId) throw new Error('userId and deviceId are required');

    const accessToken = generateToken();
    const refreshToken = generateToken();
    const now = Date.now();
    const expiresAt = new Date(now + ACCESS_TOKEN_TTL_MS).toISOString();
    const refreshExpiresAt = new Date(now + REFRESH_TOKEN_TTL_MS).toISOString();

    // Deactivate existing sessions for this device
    db.prepare(`UPDATE ${TABLE} SET is_active = 0 WHERE device_id = ? AND is_active = 1`).run(deviceId);

    const result = db.prepare(`
        INSERT INTO ${TABLE}
            (user_id, device_id, access_token_hash, refresh_token_hash,
             expires_at, refresh_expires_at, ip_address, user_agent)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        userId, deviceId,
        hashToken(accessToken), hashToken(refreshToken),
        expiresAt, refreshExpiresAt,
        context.ipAddress || null, context.userAgent || null
    );

    return {
        sessionId: result.lastInsertRowid,
        accessToken,
        refreshToken,
        expiresAt,
        refreshExpiresAt,
        tokenType: 'Bearer'
    };
}

async function validateAccessToken(accessToken) {
    const hash = hashToken(accessToken);
    const session = db.prepare(`
        SELECT * FROM ${TABLE}
        WHERE access_token_hash = ? AND is_active = 1
    `).get(hash);

    if (!session) return null;
    if (new Date(session.expires_at) < new Date()) return null;

    let role = 'user';
    try {
        const user = db.prepare('SELECT role FROM users WHERE id = ?').get(session.user_id);
        if (user) role = user.role || 'user';
    } catch (_) {}

    return {
        sessionId: session.id,
        userId: session.user_id,
        deviceId: session.device_id,
        role,
        expiresAt: session.expires_at
    };
}

function refreshSession(refreshToken) {
    const hash = hashToken(refreshToken);
    const session = db.prepare(`
        SELECT * FROM ${TABLE} WHERE refresh_token_hash = ? AND is_active = 1
    `).get(hash);

    if (!session) return null;
    if (new Date(session.refresh_expires_at) < new Date()) {
        db.prepare(`UPDATE ${TABLE} SET is_active = 0 WHERE id = ?`).run(session.id);
        return null;
    }

    const newAccessToken = generateToken();
    const newRefreshToken = generateToken();
    const now = Date.now();
    const expiresAt = new Date(now + ACCESS_TOKEN_TTL_MS).toISOString();
    const refreshExpiresAt = new Date(now + REFRESH_TOKEN_TTL_MS).toISOString();

    db.prepare(`
        UPDATE ${TABLE}
        SET access_token_hash = ?, refresh_token_hash = ?,
            expires_at = ?, refresh_expires_at = ?,
            last_rotated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(
        hashToken(newAccessToken), hashToken(newRefreshToken),
        expiresAt, refreshExpiresAt, session.id
    );

    return {
        sessionId: session.id,
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresAt,
        refreshExpiresAt,
        tokenType: 'Bearer'
    };
}

function revokeSession(sessionId) {
    db.prepare(`UPDATE ${TABLE} SET is_active = 0 WHERE id = ?`).run(sessionId);
    return true;
}

function revokeDeviceSessions(deviceId) {
    const result = db.prepare(`UPDATE ${TABLE} SET is_active = 0 WHERE device_id = ? AND is_active = 1`).run(deviceId);
    return result.changes;
}

function revokeAllUserSessions(userId, exceptDeviceId = null) {
    if (exceptDeviceId) {
        return db.prepare(`
            UPDATE ${TABLE} SET is_active = 0
            WHERE user_id = ? AND device_id != ? AND is_active = 1
        `).run(userId, exceptDeviceId).changes;
    }
    return db.prepare(`UPDATE ${TABLE} SET is_active = 0 WHERE user_id = ? AND is_active = 1`).run(userId).changes;
}

function getActiveSessions(userId) {
    return db.prepare(`
        SELECT id, device_id, expires_at, refresh_expires_at, created_at, last_rotated_at
        FROM ${TABLE} WHERE user_id = ? AND is_active = 1
        ORDER BY created_at DESC
    `).all(userId).map((s) => ({
        sessionId: s.id,
        deviceId: s.device_id,
        expiresAt: s.expires_at,
        refreshExpiresAt: s.refresh_expires_at,
        createdAt: s.created_at,
        lastRotatedAt: s.last_rotated_at
    }));
}

function getSessionById(sessionId) {
    const s = db.prepare(`SELECT * FROM ${TABLE} WHERE id = ?`).get(sessionId);
    if (!s) return null;
    return {
        sessionId: s.id,
        userId: s.user_id,
        deviceId: s.device_id,
        isActive: s.is_active === 1,
        expiresAt: s.expires_at,
        refreshExpiresAt: s.refresh_expires_at
    };
}

function cleanupExpiredSessions() {
    return db.prepare(`
        UPDATE ${TABLE} SET is_active = 0
        WHERE is_active = 1 AND refresh_expires_at < datetime('now')
    `).run().changes;
}

module.exports = {
    ACCESS_TOKEN_TTL_MS,
    REFRESH_TOKEN_TTL_MS,
    TABLE,
    ensureSchema,
    hashToken,
    generateToken,
    createSession,
    validateAccessToken,
    refreshSession,
    revokeSession,
    revokeDeviceSessions,
    revokeAllUserSessions,
    getActiveSessions,
    getSessionById,
    cleanupExpiredSessions
};
