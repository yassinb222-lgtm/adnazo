/**
 * Trust & Moderation Core (Phase 7.11)
 * Admin-review reports, warnings, trust score, public badges.
 * No AI, no automatic bans.
 */
const { db } = require("../../../db");

const ALLOWED_REASONS = [
    "spam",
    "fraud",
    "fake_product",
    "duplicate",
    "prohibited_content",
    "other"
];

const ALLOWED_STATUSES = ["open", "reviewing", "resolved", "rejected"];
const COMPLETED_AD_STATUSES = ["sold", "completed", "closed"];

function ensureTrustModerationTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS moderation_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER NOT NULL,
            target_type TEXT NOT NULL,
            target_id INTEGER NOT NULL,
            reason TEXT NOT NULL,
            details TEXT,
            status TEXT NOT NULL DEFAULT 'open',
            resolution_note TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_moderation_reports_reporter ON moderation_reports(reporter_id);
        CREATE INDEX IF NOT EXISTS idx_moderation_reports_status ON moderation_reports(status);
        CREATE INDEX IF NOT EXISTS idx_moderation_reports_target ON moderation_reports(target_type, target_id);

        CREATE TABLE IF NOT EXISTS user_warnings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            reason TEXT NOT NULL,
            admin_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_user_warnings_user_id ON user_warnings(user_id);
        CREATE INDEX IF NOT EXISTS idx_user_warnings_admin_id ON user_warnings(admin_id);
    `);
}
ensureTrustModerationTables();

function writeAudit(userId, action, entityType, entityId, metadata) {
    try {
        const cols = db.prepare("PRAGMA table_info(audit_logs)").all().map((c) => c.name);
        if (!cols.length) return;
        const fields = [];
        const placeholders = [];
        const values = [];
        if (cols.includes("user_id")) {
            fields.push("user_id");
            placeholders.push("?");
            values.push(userId);
        }
        if (cols.includes("action")) {
            fields.push("action");
            placeholders.push("?");
            values.push(action);
        }
        if (cols.includes("entity_type")) {
            fields.push("entity_type");
            placeholders.push("?");
            values.push(entityType);
        }
        if (cols.includes("entity_id")) {
            fields.push("entity_id");
            placeholders.push("?");
            values.push(entityId);
        }
        const metaCol = cols.includes("metadata") ? "metadata"
            : cols.includes("metadata_json") ? "metadata_json"
                : cols.includes("details") ? "details"
                    : null;
        if (metaCol) {
            fields.push(metaCol);
            placeholders.push("?");
            values.push(JSON.stringify(metadata || {}));
        }
        if (!fields.length) return;
        db.prepare(
            `INSERT INTO audit_logs (${fields.join(", ")}) VALUES (${placeholders.join(", ")})`
        ).run(...values);
    } catch (_) { /* audit must not break moderation */ }
}

function parsePositiveId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function normalizeReason(reason) {
    return String(reason || "").trim().toLowerCase();
}

function accountAgePoints(createdAt) {
    if (!createdAt) return 0;
    const days = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 86400000);
    if (days >= 365) return 20;
    if (days >= 90) return 15;
    if (days >= 30) return 10;
    if (days >= 7) return 5;
    return 0;
}

function isUserVerified(userId) {
    try {
        const user = db.prepare("SELECT is_verified FROM users WHERE id = ?").get(userId);
        if (user && Number(user.is_verified) === 1) return true;
    } catch (_) { /* column may be missing */ }
    try {
        const row = db.prepare(
            `SELECT id FROM verification_requests
             WHERE user_id = ? AND status = 'approved'
             LIMIT 1`
        ).get(userId);
        if (row) return true;
    } catch (_) { /* table may be missing */ }
    return false;
}

function reviewStats(userId) {
    try {
        const cols = db.prepare("PRAGMA table_info(reviews)").all().map((c) => c.name);
        let where = "seller_id = ?";
        if (!cols.includes("seller_id") && cols.includes("advertiser_id")) {
            where = "advertiser_id = ?";
        }
        const row = db.prepare(
            `SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count FROM reviews WHERE ${where}`
        ).get(userId);
        return {
            avgRating: Number(row && row.avg_rating) || 0,
            reviewCount: Number(row && row.review_count) || 0
        };
    } catch (_) {
        return { avgRating: 0, reviewCount: 0 };
    }
}

function completedAdsCount(userId) {
    try {
        const placeholders = COMPLETED_AD_STATUSES.map(() => "?").join(", ");
        const row = db.prepare(
            `SELECT COUNT(*) AS c FROM ads
             WHERE advertiser_id = ? AND status IN (${placeholders})`
        ).get(userId, ...COMPLETED_AD_STATUSES);
        return Number(row && row.c) || 0;
    } catch (_) {
        return 0;
    }
}

function reportsReceivedCount(userId) {
    try {
        const row = db.prepare(
            `SELECT COUNT(*) AS c FROM moderation_reports
             WHERE status IN ('open', 'reviewing', 'resolved')
               AND (
                    (target_type = 'user' AND target_id = ?)
                    OR (
                        target_type = 'ad'
                        AND target_id IN (SELECT id FROM ads WHERE advertiser_id = ?)
                    )
               )`
        ).get(userId, userId);
        return Number(row && row.c) || 0;
    } catch (_) {
        return 0;
    }
}

function badgeForScore(score) {
    if (score >= 90) return "Top Seller";
    if (score >= 70) return "Trusted Seller";
    if (score >= 40) return "Verified Seller";
    return "New Seller";
}

function calculateTrustScore(userId) {
    const user = db.prepare("SELECT id, created_at FROM users WHERE id = ?").get(userId);
    if (!user) return null;

    const age = accountAgePoints(user.created_at);
    const verified = isUserVerified(userId) ? 15 : 0;
    const reviews = reviewStats(userId);
    const reviewAvgPoints = Math.round((Math.min(Math.max(reviews.avgRating, 0), 5) / 5) * 10);
    const reviewCountPoints = Math.min(10, reviews.reviewCount);
    const reviewPoints = reviewAvgPoints + reviewCountPoints;
    const adsCount = completedAdsCount(userId);
    const adsPoints = Math.min(15, adsCount * 3);
    const reports = reportsReceivedCount(userId);
    const reportPenalty = Math.min(40, reports * 5);

    const raw = 30 + age + verified + reviewPoints + adsPoints - reportPenalty;
    const score = Math.max(0, Math.min(100, raw));

    return {
        user_id: userId,
        trust_score: score,
        badge: badgeForScore(score),
        breakdown: {
            base: 30,
            account_age: age,
            verified,
            reviews: reviewPoints,
            completed_ads: adsPoints,
            reports_received: -reportPenalty
        }
    };
}

module.exports = {
    ALLOWED_REASONS,
    ALLOWED_STATUSES,
    ensureTrustModerationTables,
    writeAudit,
    parsePositiveId,
    normalizeReason,
    calculateTrustScore,
    badgeForScore
};
