/**
 * Reputation Service (Phase 15.0)
 * Seller/buyer/trust scores, levels, and history.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./trust-ecosystem-schema');

const TRUST_LEVELS = ['New', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Verified'];

const LEVEL_THRESHOLDS = [
    { level: 'Verified', min: 95 },
    { level: 'Platinum', min: 85 },
    { level: 'Gold', min: 70 },
    { level: 'Silver', min: 55 },
    { level: 'Bronze', min: 40 },
    { level: 'New', min: 0 }
];

const SCORE_EVENTS = {
    POSITIVE_REVIEW: { seller: 5, buyer: 3, trust: 4 },
    NEGATIVE_REVIEW: { seller: -8, buyer: -6, trust: -7 },
    VERIFICATION: { seller: 10, buyer: 5, trust: 12 },
    DISPUTE_LOST: { seller: -15, buyer: -15, trust: -20 },
    DISPUTE_WON: { seller: 5, buyer: 5, trust: 8 },
    FRAUD_PENALTY: { seller: -25, buyer: -25, trust: -30 },
    COMPLETED_SALE: { seller: 3, buyer: 2, trust: 2 },
    COMPLETED_PURCHASE: { seller: 1, buyer: 3, trust: 2 }
};

ensureSchema();

function clampScore(score) {
    return Math.max(0, Math.min(100, Math.round(score * 100) / 100));
}

function levelFromScore(score, hasVerifiedBadge = false) {
    if (hasVerifiedBadge && score >= 40) return 'Verified';
    for (const t of LEVEL_THRESHOLDS) {
        if (score >= t.min) return t.level;
    }
    return 'New';
}

function getOrCreateReputation(userId) {
    let row = db.prepare('SELECT * FROM user_reputation WHERE user_id = ? AND deleted_at IS NULL').get(userId);
    if (!row) {
        db.prepare(`
            INSERT INTO user_reputation (user_id, seller_score, buyer_score, trust_score, trust_level)
            VALUES (?, 50, 50, 50, 'New')
        `).run(userId);
        row = db.prepare('SELECT * FROM user_reputation WHERE user_id = ?').get(userId);
    }
    return row;
}

function hasVerifiedBadge(userId) {
    const v = db.prepare(`
        SELECT 1 FROM trust_verification_requests
        WHERE user_id = ? AND status = 'approved' AND deleted_at IS NULL LIMIT 1
    `).get(userId);
    return !!v;
}

function calculateScore(userId) {
    const rep = getOrCreateReputation(userId);
    const avgRating = rep.avg_rating || 0;
    const ratingBonus = (avgRating - 3) * 5;
    const eventBonus = (rep.positive_events - rep.negative_events) * 0.5;
    const fraudPenalty = rep.fraud_penalties * 5;
    const seller = clampScore(rep.seller_score + ratingBonus * 0.3 - fraudPenalty * 0.5);
    const buyer = clampScore(rep.buyer_score + ratingBonus * 0.2 - fraudPenalty * 0.5);
    const trust = clampScore((seller + buyer) / 2 + eventBonus - fraudPenalty);
    const level = levelFromScore(trust, hasVerifiedBadge(userId));
    return { userId, seller_score: seller, buyer_score: buyer, trust_score: trust, trust_level: level };
}

function recordHistory(userId, eventType, deltas, reason, sourceType = null, sourceId = null, metadata = null) {
    db.prepare(`
        INSERT INTO reputation_history
            (user_id, event_type, delta, seller_delta, buyer_delta, reason, source_type, source_id, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        userId, eventType, deltas.trust || 0, deltas.seller || 0, deltas.buyer || 0,
        reason, sourceType, sourceId, metadata ? JSON.stringify(metadata) : null
    );
}

function updateScore(userId, eventType, reason = null, sourceType = null, sourceId = null) {
    const deltas = SCORE_EVENTS[eventType] || { seller: 0, buyer: 0, trust: 0 };
    const rep = getOrCreateReputation(userId);
    const seller = clampScore(rep.seller_score + (deltas.seller || 0));
    const buyer = clampScore(rep.buyer_score + (deltas.buyer || 0));
    const trust = clampScore(rep.trust_score + (deltas.trust || 0));
    const isPositive = (deltas.trust || 0) >= 0;
    const isFraud = eventType === 'FRAUD_PENALTY';

    db.prepare(`
        UPDATE user_reputation SET
            seller_score = ?, buyer_score = ?, trust_score = ?,
            positive_events = positive_events + ?,
            negative_events = negative_events + ?,
            fraud_penalties = fraud_penalties + ?,
            trust_level = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
    `).run(
        seller, buyer, trust,
        isPositive && !isFraud ? 1 : 0,
        !isPositive || isFraud ? 1 : 0,
        isFraud ? 1 : 0,
        levelFromScore(trust, hasVerifiedBadge(userId)),
        userId
    );

    recordHistory(userId, eventType, deltas, reason, sourceType, sourceId);
    return calculateScore(userId);
}

function getUserTrustLevel(userId) {
    const scores = calculateScore(userId);
    return scores.trust_level;
}

function getReputationHistory(userId, limit = 50) {
    return db.prepare(`
        SELECT * FROM reputation_history WHERE user_id = ?
        ORDER BY created_at DESC LIMIT ?
    `).all(userId, limit);
}

function getUserReputation(userId) {
    const scores = calculateScore(userId);
    const rep = getOrCreateReputation(userId);
    return { ...rep, ...scores };
}

function recalculateFromReviews(userId) {
    const stats = db.prepare(`
        SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM reviews
        WHERE (target_user_id = ? OR advertiser_id = ?) AND deleted_at IS NULL
        AND (status IS NULL OR status = 'approved')
    `).get(userId, userId);
    db.prepare(`
        UPDATE user_reputation SET review_count = ?, avg_rating = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
    `).run(stats.cnt || 0, stats.avg_rating || 0, userId);
    return calculateScore(userId);
}

module.exports = {
    TRUST_LEVELS,
    SCORE_EVENTS,
    calculateScore,
    updateScore,
    getUserTrustLevel,
    getReputationHistory,
    getUserReputation,
    getOrCreateReputation,
    recalculateFromReviews,
    levelFromScore,
    clampScore
};
