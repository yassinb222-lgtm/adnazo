/**
 * Password-reset tokens: cryptographically random, hashed at rest,
 * single-use, and time-limited. Raw tokens are never logged.
 */
const crypto = require("crypto");
const { db } = require("../../../db");

const GENERIC_FORGOT_MESSAGE = "If an account exists, a reset link has been sent.";
const TOKEN_BYTES = 32;
const TOKEN_TTL_MS = 60 * 60 * 1000;

function ensurePasswordResetTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at TEXT NOT NULL,
            used_at TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
        CREATE INDEX IF NOT EXISTS idx_password_reset_hash ON password_reset_tokens(token_hash);
    `);
}

function hashToken(token) {
    return crypto.createHash("sha256").update(String(token || ""), "utf8").digest("hex");
}

function issueResetToken(userId) {
    ensurePasswordResetTable();
    db.prepare(
        `UPDATE password_reset_tokens
         SET used_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND used_at IS NULL`
    ).run(userId);

    const token = crypto.randomBytes(TOKEN_BYTES).toString("hex");
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
    db.prepare(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`
    ).run(userId, hashToken(token), expiresAt);
    return token;
}

function findValidResetRow(token) {
    ensurePasswordResetTable();
    const row = db.prepare(
        `SELECT id, user_id, expires_at, used_at
         FROM password_reset_tokens
         WHERE token_hash = ?`
    ).get(hashToken(token));
    if (!row || row.used_at) return null;
    const expires = Date.parse(row.expires_at);
    if (!Number.isFinite(expires) || expires <= Date.now()) return null;
    return row;
}

function consumeResetToken(row) {
    db.prepare(
        `UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(row.id);
    db.prepare(
        `UPDATE password_reset_tokens
         SET used_at = CURRENT_TIMESTAMP
         WHERE user_id = ? AND used_at IS NULL`
    ).run(row.user_id);
}

function buildResetLink(token) {
    const base = String(process.env.APP_URL || "https://adnazo.com").replace(/\/+$/, "");
    return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

module.exports = {
    GENERIC_FORGOT_MESSAGE,
    TOKEN_TTL_MS,
    ensurePasswordResetTable,
    hashToken,
    issueResetToken,
    findValidResetRow,
    consumeResetToken,
    buildResetLink
};
