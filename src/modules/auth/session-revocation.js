/**
 * Global session revocation (password reset / password change).
 *
 * users.token_version is the authoritative, SQLite-backed revocation
 * counter. JWTs carry claim `tv`. Auth middleware rejects tokens whose
 * `tv` does not match the live database value.
 *
 * This works across Node processes because the database is the source of
 * truth. A DB read failure fails closed (does not authenticate).
 */
const { db } = require('../../../db');

const TOKEN_VERSION_CLAIM = 'tv';

let columnReady = false;

function usersHasTokenVersionColumn() {
    const cols = db.prepare('PRAGMA table_info(users)').all();
    return cols.some((c) => c.name === 'token_version');
}

function ensureTokenVersionColumn() {
    if (columnReady) return;
    if (!usersHasTokenVersionColumn()) {
        db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
    }
    columnReady = true;
}

function loadTokenVersion(userId) {
    ensureTokenVersionColumn();
    if (userId == null) {
        return { found: false, version: null };
    }
    const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(userId);
    if (!row) {
        return { found: false, version: null };
    }
    return { found: true, version: Number(row.token_version) || 0 };
}

function resolveTokenVersionForUser(user) {
    if (user && user.token_version != null && user.token_version !== '') {
        const n = Number(user.token_version);
        if (Number.isFinite(n)) return n;
    }
    if (user && user.id != null) {
        try {
            const loaded = loadTokenVersion(user.id);
            if (loaded.found) return loaded.version;
        } catch (_) {
            /* signing still proceeds with 0; auth will fail closed on verify */
        }
    }
    return 0;
}

function jwtClaimsForUser(user) {
    return { [TOKEN_VERSION_CLAIM]: resolveTokenVersionForUser(user) };
}

function assertJwtSessionValid(decoded) {
    if (!decoded || decoded.id == null) {
        const err = new Error('UNAUTHORIZED');
        err.statusCode = 401;
        err.code = 'UNAUTHORIZED';
        throw err;
    }

    let loaded;
    try {
        loaded = loadTokenVersion(decoded.id);
    } catch (cause) {
        const err = new Error('AUTH_UNAVAILABLE');
        err.statusCode = 503;
        err.code = 'AUTH_UNAVAILABLE';
        err.cause = cause;
        throw err;
    }

    if (!loaded.found) {
        const err = new Error('UNAUTHORIZED');
        err.statusCode = 401;
        err.code = 'UNAUTHORIZED';
        throw err;
    }

    const claim = decoded[TOKEN_VERSION_CLAIM];
    const tokenVersion = claim == null || claim === '' ? 0 : Number(claim);
    if (!Number.isFinite(tokenVersion) || tokenVersion !== loaded.version) {
        const err = new Error('UNAUTHORIZED');
        err.statusCode = 401;
        err.code = 'TOKEN_REVOKED';
        throw err;
    }
}

function deactivateMobileSessions(userId) {
    const tables = [
        'UPDATE mobile_auth_tokens SET is_active = 0 WHERE user_id = ?',
        'UPDATE mb_device_sessions SET is_active = 0 WHERE user_id = ?',
        'UPDATE mobile_sessions SET is_active = 0 WHERE user_id = ? AND is_active = 1'
    ];
    for (const sql of tables) {
        try {
            db.prepare(sql).run(userId);
        } catch (_) {
            /* table may not exist in every environment */
        }
    }
}

function bumpTokenVersionAndDeactivate(userId) {
    const updated = db.prepare(
        'UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?'
    ).run(userId);
    if (updated.changes !== 1) {
        throw new Error('USER_NOT_FOUND');
    }
    deactivateMobileSessions(userId);
    const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(userId);
    return Number(row.token_version);
}

/**
 * Increment token_version and deactivate stored mobile refresh/access sessions.
 * @returns {number} new token_version
 */
function revokeAllSessionsForUser(userId) {
    if (userId == null) {
        throw new Error('userId is required');
    }
    ensureTokenVersionColumn();
    return db.transaction(() => bumpTokenVersionAndDeactivate(userId))();
}

/**
 * Apply a new password hash and revoke every session in one SQLite transaction
 * so a reset cannot persist a new password while leaving old tokens valid.
 * @returns {number} new token_version
 */
function applyPasswordAndRevokeSessions(userId, hashedPassword) {
    if (userId == null || hashedPassword == null) {
        throw new Error('userId and hashedPassword are required');
    }
    ensureTokenVersionColumn();
    return db.transaction(() => {
        const updated = db.prepare(
            `UPDATE users
             SET password = ?, token_version = COALESCE(token_version, 0) + 1
             WHERE id = ?`
        ).run(hashedPassword, userId);
        if (updated.changes !== 1) {
            throw new Error('USER_NOT_FOUND');
        }
        deactivateMobileSessions(userId);
        const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(userId);
        return Number(row.token_version);
    })();
}

module.exports = {
    TOKEN_VERSION_CLAIM,
    ensureTokenVersionColumn,
    loadTokenVersion,
    resolveTokenVersionForUser,
    jwtClaimsForUser,
    assertJwtSessionValid,
    revokeAllSessionsForUser,
    applyPasswordAndRevokeSessions,
    deactivateMobileSessions
};
