/**
 * Chat Moderation (Phase 14.7)
 *
 * Spam detection, rate limiting, blocked words, abuse reporting, user blocking.
 */
const { db } = require('../../db');

const BLOCKED_WORDS = [
    'spam', 'scam', 'viagra', 'casino', 'lottery winner', 'click here now',
    'free money', 'nigerian prince', 'crypto giveaway'
];

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_MESSAGES = 30;
const SPAM_DUPLICATE_THRESHOLD = 5;
const SPAM_DUPLICATE_WINDOW_MS = 5 * 60 * 1000;

const recentMessages = new Map();

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS user_blocks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            blocker_id INTEGER NOT NULL,
            blocked_id INTEGER NOT NULL,
            reason TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            deleted_at DATETIME,
            UNIQUE(blocker_id, blocked_id)
        );
        CREATE TABLE IF NOT EXISTS abuse_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER NOT NULL,
            reported_user_id INTEGER,
            message_id INTEGER,
            conversation_id INTEGER,
            reason TEXT NOT NULL,
            status VARCHAR(20) DEFAULT 'open',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            deleted_at DATETIME
        );
        CREATE TABLE IF NOT EXISTS chat_abuse_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER NOT NULL,
            reported_user_id INTEGER,
            message_id INTEGER,
            conversation_id INTEGER,
            reason TEXT NOT NULL,
            status VARCHAR(20) DEFAULT 'open',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS chat_rate_limits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            window_start DATETIME NOT NULL,
            message_count INTEGER DEFAULT 0,
            UNIQUE(user_id, window_start)
        );
        CREATE TABLE IF NOT EXISTS chat_blocks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            blocker_id INTEGER,
            blocked_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(blocker_id, blocked_id)
        );
    `);

    // Migrate legacy chat_blocks into user_blocks
    try {
        const legacy = db.prepare('SELECT blocker_id, blocked_id, created_at FROM chat_blocks').all();
        for (const row of legacy) {
            db.prepare(`
                INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at)
                VALUES (?, ?, ?)
            `).run(row.blocker_id, row.blocked_id, row.created_at);
        }
    } catch (_) {}
}

ensureSchema();

function checkContent(content) {
    const lower = content.toLowerCase();
    for (const word of BLOCKED_WORDS) {
        if (lower.includes(word)) {
            throw new Error(`Message contains blocked content: "${word}"`);
        }
    }

    if (detectSpam(content)) {
        throw new Error('Message flagged as spam');
    }

    return true;
}

function detectSpam(content) {
    const urls = (content.match(/https?:\/\//gi) || []).length;
    if (urls > 3) return true;

    const capsRatio = (content.replace(/[^A-Z]/g, '').length) / Math.max(content.length, 1);
    if (capsRatio > 0.7 && content.length > 20) return true;

    return false;
}

function checkRateLimit(userId) {
    const windowStart = new Date(Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_WINDOW_MS)
        .toISOString();

    let row = db.prepare(
        'SELECT * FROM chat_rate_limits WHERE user_id = ? AND window_start = ?'
    ).get(userId, windowStart);

    if (!row) {
        db.prepare(
            'INSERT INTO chat_rate_limits (user_id, window_start, message_count) VALUES (?, ?, 0)'
        ).run(userId, windowStart);
        row = { message_count: 0 };
    }

    if (row.message_count >= RATE_LIMIT_MAX_MESSAGES) {
        throw new Error('Rate limit exceeded. Please slow down.');
    }

    return true;
}

function recordMessage(userId, content) {
    const windowStart = new Date(Math.floor(Date.now() / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_WINDOW_MS)
        .toISOString();

    db.prepare(`
        UPDATE chat_rate_limits SET message_count = message_count + 1
        WHERE user_id = ? AND window_start = ?
    `).run(userId, windowStart);

    if (content) {
        const key = `${userId}:${content.slice(0, 100)}`;
        const now = Date.now();
        const history = recentMessages.get(key) || [];
        history.push(now);
        const filtered = history.filter((t) => now - t < SPAM_DUPLICATE_WINDOW_MS);
        recentMessages.set(key, filtered);
        if (filtered.length >= SPAM_DUPLICATE_THRESHOLD) {
            throw new Error('Duplicate message spam detected');
        }
    }
}

function isBlocked(blockerId, blockedId) {
    const block = db.prepare(`
        SELECT id FROM user_blocks
        WHERE blocker_id = ? AND blocked_id = ? AND deleted_at IS NULL
    `).get(blockerId, blockedId);
    return !!block;
}

function checkBlock(blockerId, senderId) {
    if (isBlocked(blockerId, senderId)) {
        throw new Error('You are blocked by this user');
    }
    return false;
}

function checkMutualBlock(userA, userB) {
    if (isBlocked(userA, userB)) {
        throw new Error('You have blocked this user');
    }
    if (isBlocked(userB, userA)) {
        throw new Error('You are blocked by this user');
    }
    return false;
}

function blockUser(blockerId, blockedId, reason = null) {
    if (blockerId === blockedId) {
        throw new Error('Cannot block yourself');
    }
    db.prepare(`
        INSERT OR REPLACE INTO user_blocks (blocker_id, blocked_id, reason, deleted_at)
        VALUES (?, ?, ?, NULL)
    `).run(blockerId, blockedId, reason);
    // Keep legacy table in sync
    db.prepare(
        'INSERT OR IGNORE INTO chat_blocks (blocker_id, blocked_id) VALUES (?, ?)'
    ).run(blockerId, blockedId);
    return { blockerId, blockedId, blocked: true };
}

function unblockUser(blockerId, blockedId) {
    db.prepare(`
        UPDATE user_blocks SET deleted_at = CURRENT_TIMESTAMP
        WHERE blocker_id = ? AND blocked_id = ? AND deleted_at IS NULL
    `).run(blockerId, blockedId);
    db.prepare(
        'DELETE FROM chat_blocks WHERE blocker_id = ? AND blocked_id = ?'
    ).run(blockerId, blockedId);
    return { blockerId, blockedId, blocked: false };
}

function listBlockedUsers(blockerId) {
    return db.prepare(`
        SELECT ub.blocked_id AS userId, u.full_name AS name, u.email, ub.created_at AS blockedAt
        FROM user_blocks ub
        JOIN users u ON u.id = ub.blocked_id
        WHERE ub.blocker_id = ? AND ub.deleted_at IS NULL
        ORDER BY ub.created_at DESC
    `).all(blockerId);
}

function reportAbuse(reporterId, data) {
    const { reportedUserId, messageId, conversationId, reason } = data;
    if (!reason?.trim()) throw new Error('Reason is required');

    const result = db.prepare(`
        INSERT INTO abuse_reports (reporter_id, reported_user_id, message_id, conversation_id, reason)
        VALUES (?, ?, ?, ?, ?)
    `).run(reporterId, reportedUserId || null, messageId || null, conversationId || null, reason.trim());

    // Legacy table sync
    try {
        db.prepare(`
            INSERT INTO chat_abuse_reports (reporter_id, reported_user_id, message_id, conversation_id, reason)
            VALUES (?, ?, ?, ?, ?)
        `).run(reporterId, reportedUserId || null, messageId || null, conversationId || null, reason.trim());
    } catch (_) {}

    return {
        id: result.lastInsertRowid,
        status: 'open',
        message: 'Report submitted'
    };
}

function getBlockedWords() {
    return [...BLOCKED_WORDS];
}

function getRateLimitConfig() {
    return {
        windowMs: RATE_LIMIT_WINDOW_MS,
        maxMessages: RATE_LIMIT_MAX_MESSAGES
    };
}

function resetRateLimits() {
    db.prepare('DELETE FROM chat_rate_limits').run();
    recentMessages.clear();
}

function getReportStats() {
    const open = db.prepare("SELECT COUNT(*) AS c FROM abuse_reports WHERE status = 'open' AND deleted_at IS NULL").get()?.c
        || db.prepare("SELECT COUNT(*) AS c FROM chat_abuse_reports WHERE status = 'open'").get()?.c || 0;
    const total = db.prepare('SELECT COUNT(*) AS c FROM abuse_reports WHERE deleted_at IS NULL').get()?.c
        || db.prepare('SELECT COUNT(*) AS c FROM chat_abuse_reports').get()?.c || 0;
    return { open, total };
}

module.exports = {
    ensureSchema,
    checkContent,
    detectSpam,
    checkRateLimit,
    recordMessage,
    isBlocked,
    checkBlock,
    checkMutualBlock,
    blockUser,
    unblockUser,
    listBlockedUsers,
    reportAbuse,
    getBlockedWords,
    getRateLimitConfig,
    resetRateLimits,
    getReportStats,
    BLOCKED_WORDS
};
