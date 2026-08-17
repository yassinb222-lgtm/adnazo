/**
 * Recently viewed ads core (Phase 7.8)
 * Authenticated users only. No anonymous tracking.
 */
const jwt = require("jsonwebtoken");
const { db } = require("../../../db");

const MAX_PER_USER = 1000;

function ensureRecentlyViewedAdsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS recently_viewed_ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, ad_id)
        );
        CREATE INDEX IF NOT EXISTS idx_recently_viewed_ads_user_id ON recently_viewed_ads(user_id);
        CREATE INDEX IF NOT EXISTS idx_recently_viewed_ads_viewed_at ON recently_viewed_ads(viewed_at);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_recently_viewed_ads_user_ad ON recently_viewed_ads(user_id, ad_id);
    `);
    const cols = db.prepare("PRAGMA table_info(recently_viewed_ads)").all().map((c) => c.name);
    if (!cols.includes("viewed_at")) {
        db.exec("ALTER TABLE recently_viewed_ads ADD COLUMN viewed_at DATETIME");
    }
}
ensureRecentlyViewedAdsTable();

function userIdFromRequest(req) {
    const authHeader = req && req.headers && req.headers.authorization;
    if (!authHeader) return null;
    const token = String(authHeader).startsWith("Bearer ")
        ? String(authHeader).slice(7)
        : String(authHeader);
    if (!token || !process.env.JWT_SECRET) return null;
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const id = decoded && decoded.id;
        const num = Number(id);
        return Number.isInteger(num) && num > 0 ? num : null;
    } catch (_) {
        return null;
    }
}

function pruneOldest(userId) {
    const extra = db.prepare(
        `SELECT id FROM recently_viewed_ads
         WHERE user_id = ?
         ORDER BY viewed_at DESC, id DESC
         LIMIT -1 OFFSET ?`
    ).all(userId, MAX_PER_USER);
    if (!extra.length) return;
    const ids = extra.map((row) => row.id);
    db.prepare(
        `DELETE FROM recently_viewed_ads WHERE id IN (${ids.map(() => "?").join(",")})`
    ).run(...ids);
}

function recordRecentlyViewed(userId, adId) {
    const uid = parseInt(userId, 10);
    const aid = parseInt(adId, 10);
    if (!Number.isInteger(uid) || uid <= 0) return;
    if (!Number.isInteger(aid) || aid <= 0) return;
    db.prepare(
        `INSERT INTO recently_viewed_ads (user_id, ad_id, viewed_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(user_id, ad_id) DO UPDATE SET viewed_at = CURRENT_TIMESTAMP`
    ).run(uid, aid);
    pruneOldest(uid);
}

function recordRecentlyViewedFromRequest(req, adId) {
    const userId = userIdFromRequest(req);
    if (!userId) return;
    recordRecentlyViewed(userId, adId);
}

module.exports = {
    MAX_PER_USER,
    ensureRecentlyViewedAdsTable,
    recordRecentlyViewed,
    recordRecentlyViewedFromRequest,
    pruneOldest
};
