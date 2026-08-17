/**
 * AI Governance — rate limiting, filtering, cost tracking (Phase 15.6)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./ai-marketplace-schema');

ensureSchema();

const LIMITS = {
    per_minute: process.env.NODE_ENV === 'test' ? 100000 : 30,
    per_hour: process.env.NODE_ENV === 'test' ? 1000000 : 200,
    per_day: process.env.NODE_ENV === 'test' ? 10000000 : 1000,
    max_message_length: 2000
};

const BLOCKED_PATTERNS = [
    /\b(hack|exploit|inject|sql\s*injection)\b/i,
    /\b(ignore previous|system prompt|jailbreak)\b/i,
    /<script[\s>]/i
];

const COST_UNITS = {
    search: 1,
    recommend: 2,
    optimize: 3,
    chat: 1,
    insights: 2,
    discovery: 2
};

function todayKey() {
    return new Date().toISOString().slice(0, 10);
}

function countRecent(userId, minutes) {
    return db.prepare(`
        SELECT COUNT(*) AS c FROM ai_governance_logs
        WHERE user_id = ? AND created_at >= datetime('now', ?)
    `).get(userId, `-${minutes} minutes`)?.c || 0;
}

function checkRateLimit(userId) {
    if (!userId) return { allowed: true };
    const minute = countRecent(userId, 1);
    const hour = countRecent(userId, 60);
    const day = db.prepare(`
        SELECT COUNT(*) AS c FROM ai_governance_logs
        WHERE user_id = ? AND date(created_at) = date('now')
    `).get(userId)?.c || 0;

    if (minute >= LIMITS.per_minute) return { allowed: false, reason: 'rate_limit_minute' };
    if (hour >= LIMITS.per_hour) return { allowed: false, reason: 'rate_limit_hour' };
    if (day >= LIMITS.per_day) return { allowed: false, reason: 'rate_limit_day' };
    return { allowed: true };
}

function filterPrompt(text) {
    const msg = String(text || '').trim();
    if (!msg) return { allowed: false, reason: 'empty_message' };
    if (msg.length > LIMITS.max_message_length) return { allowed: false, reason: 'message_too_long' };
    for (const pattern of BLOCKED_PATTERNS) {
        if (pattern.test(msg)) return { allowed: false, reason: 'blocked_content' };
    }
    return { allowed: true, sanitized: msg };
}

function logAction(userId, action, { blocked = false, reason = null, costUnits = 0 } = {}) {
    db.prepare(`
        INSERT INTO ai_governance_logs (user_id, action, blocked, reason, cost_units)
        VALUES (?, ?, ?, ?, ?)
    `).run(userId, action, blocked ? 1 : 0, reason, costUnits);
}

function trackCost(userId, feature, units = 1) {
    const cost = (COST_UNITS[feature] || 1) * units;
    db.prepare(`
        INSERT INTO ai_cost_tracking (user_id, feature, units, cost_estimate, metric_date)
        VALUES (?, ?, ?, ?, ?)
    `).run(userId, feature, units, cost, todayKey());
    return cost;
}

function enforce(userId, message, action = 'chat') {
    const rate = checkRateLimit(userId);
    if (!rate.allowed) {
        logAction(userId, action, { blocked: true, reason: rate.reason });
        return { allowed: false, reason: rate.reason, fallback: getFallbackResponse(rate.reason) };
    }
    const filtered = filterPrompt(message);
    if (!filtered.allowed) {
        logAction(userId, action, { blocked: true, reason: filtered.reason });
        return { allowed: false, reason: filtered.reason, fallback: getFallbackResponse(filtered.reason) };
    }
    const cost = trackCost(userId, action);
    logAction(userId, action, { blocked: false, costUnits: cost });
    return { allowed: true, sanitized: filtered.sanitized, cost };
}

function getFallbackResponse(reason) {
    const map = {
        rate_limit_minute: 'Please wait a moment before sending another message.',
        rate_limit_hour: 'You have reached the hourly AI limit. Try again later.',
        rate_limit_day: 'Daily AI usage limit reached. Please try again tomorrow.',
        blocked_content: 'Your message could not be processed. Please rephrase.',
        message_too_long: 'Message is too long. Please shorten your request.',
        empty_message: 'Please enter a message.'
    };
    return map[reason] || 'AI assistant is temporarily unavailable. Please try again.';
}

function getUsageStats(userId, days = 7) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const actions = db.prepare(`
        SELECT action, COUNT(*) AS count, SUM(cost_units) AS units
        FROM ai_governance_logs WHERE user_id = ? AND date(created_at) >= ?
        GROUP BY action
    `).all(userId, since);
    const costs = db.prepare(`
        SELECT feature, SUM(cost_estimate) AS total FROM ai_cost_tracking
        WHERE user_id = ? AND metric_date >= ? GROUP BY feature
    `).all(userId, since);
    return { actions, costs, limits: LIMITS };
}

module.exports = {
    LIMITS, COST_UNITS,
    checkRateLimit, filterPrompt, enforce, trackCost, logAction,
    getFallbackResponse, getUsageStats
};
