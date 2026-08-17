/**
 * Fraud Detection (Phase 15.0)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../trust/trust-ecosystem-schema');

ensureSchema();

const RISK_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

function riskFromScore(score) {
    if (score >= 80) return 'Critical';
    if (score >= 60) return 'High';
    if (score >= 35) return 'Medium';
    return 'Low';
}

function flagUser(userId, flagType, riskLevel, reason, metadata = null, listingId = null) {
    const result = db.prepare(`
        INSERT INTO trust_fraud_flags (user_id, listing_id, flag_type, risk_level, reason, metadata)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, listingId, flagType, riskLevel, reason, metadata ? JSON.stringify(metadata) : null);
    return db.prepare('SELECT * FROM trust_fraud_flags WHERE id = ?').get(result.lastInsertRowid);
}

function analyzeUser(userId) {
    const signals = [];
    let score = 0;

    const dupAccounts = db.prepare(`
        SELECT COUNT(*) AS c FROM users u1
        JOIN users u2 ON u1.email = u2.email AND u1.id != u2.id
        WHERE u1.id = ?
    `).get(userId);
    if (dupAccounts && dupAccounts.c > 0) {
        signals.push({ type: 'duplicate_accounts', weight: 40 });
        score += 40;
    }

    const recentReviews = db.prepare(`
        SELECT COUNT(*) AS c FROM reviews WHERE user_id = ? AND created_at >= datetime('now', '-1 day')
    `).get(userId);
    if (recentReviews && recentReviews.c > 10) {
        signals.push({ type: 'review_spam', weight: 25 });
        score += 25;
    }

    const fraudFlags = db.prepare(`
        SELECT COUNT(*) AS c FROM trust_fraud_flags
        WHERE user_id = ? AND is_resolved = 0 AND deleted_at IS NULL
    `).get(userId);
    if (fraudFlags && fraudFlags.c > 0) {
        signals.push({ type: 'existing_flags', weight: fraudFlags.c * 10 });
        score += fraudFlags.c * 10;
    }

    const listings = db.prepare(`
        SELECT COUNT(*) AS c FROM ads WHERE advertiser_id = ? AND created_at >= datetime('now', '-1 hour')
    `).get(userId);
    if (listings && listings.c > 20) {
        signals.push({ type: 'listing_abuse', weight: 30 });
        score += 30;
    }

    const riskLevel = riskFromScore(Math.min(score, 100));
    return { userId, riskScore: Math.min(score, 100), riskLevel, signals };
}

function analyzeListing(listingId, advertiserId) {
    const signals = [];
    let score = 0;

    const listing = db.prepare('SELECT * FROM ads WHERE id = ?').get(listingId);
    if (!listing) return { listingId, riskScore: 0, riskLevel: 'Low', signals: [] };

    if (listing.title && listing.title.length < 5) {
        signals.push({ type: 'low_quality_title', weight: 10 });
        score += 10;
    }
    if (listing.description && listing.description.length < 20) {
        signals.push({ type: 'low_quality_description', weight: 15 });
        score += 15;
    }

    const dupListings = db.prepare(`
        SELECT COUNT(*) AS c FROM ads WHERE advertiser_id = ? AND title = ? AND id != ?
    `).get(advertiserId, listing.title, listingId);
    if (dupListings && dupListings.c > 0) {
        signals.push({ type: 'duplicate_listing', weight: 35 });
        score += 35;
    }

    const userAnalysis = analyzeUser(advertiserId);
    score += userAnalysis.riskScore * 0.3;

    const riskLevel = riskFromScore(Math.min(score, 100));
    return { listingId, advertiserId, riskScore: Math.min(score, 100), riskLevel, signals };
}

function calculateRiskScore(userId, listingId = null) {
    const user = analyzeUser(userId);
    if (!listingId) return user;
    const listing = analyzeListing(listingId, userId);
    const combined = Math.min(100, Math.round(user.riskScore * 0.6 + listing.riskScore * 0.4));
    return { userId, listingId, riskScore: combined, riskLevel: riskFromScore(combined), user, listing };
}

function generateFraudReport(userId) {
    const analysis = calculateRiskScore(userId);
    const flags = db.prepare(`
        SELECT * FROM trust_fraud_flags WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY created_at DESC LIMIT 50
    `).all(userId);
    return {
        generatedAt: new Date().toISOString(),
        userId,
        analysis,
        flags,
        recommendations: analysis.riskLevel === 'Critical' || analysis.riskLevel === 'High'
            ? ['Suspend account review', 'Manual verification required']
            : ['Continue monitoring']
    };
}

module.exports = {
    RISK_LEVELS,
    analyzeUser,
    analyzeListing,
    calculateRiskScore,
    generateFraudReport,
    flagUser,
    riskFromScore
};
