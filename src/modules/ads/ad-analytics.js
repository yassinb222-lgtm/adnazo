/**
 * Ad favorites/views analytics (Phase 7.5)
 */
const { db } = require("../../../db");

function ensureAdAnalyticsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ad_analytics (
            ad_id INTEGER PRIMARY KEY,
            view_count INTEGER NOT NULL DEFAULT 0,
            favorite_count INTEGER NOT NULL DEFAULT 0,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_ad_analytics_ad_id ON ad_analytics(ad_id);
    `);
}
ensureAdAnalyticsTable();

function incrementView(adId) {
    const id = parseInt(adId, 10);
    if (!Number.isInteger(id) || id <= 0) return;
    db.prepare(`
        INSERT INTO ad_analytics (ad_id, view_count, favorite_count, updated_at)
        VALUES (?, 1, 0, CURRENT_TIMESTAMP)
        ON CONFLICT(ad_id) DO UPDATE SET
            view_count = view_count + 1,
            updated_at = CURRENT_TIMESTAMP
    `).run(id);
}

function incrementFavorite(adId) {
    const id = parseInt(adId, 10);
    if (!Number.isInteger(id) || id <= 0) return;
    db.prepare(`
        INSERT INTO ad_analytics (ad_id, view_count, favorite_count, updated_at)
        VALUES (?, 0, 1, CURRENT_TIMESTAMP)
        ON CONFLICT(ad_id) DO UPDATE SET
            favorite_count = favorite_count + 1,
            updated_at = CURRENT_TIMESTAMP
    `).run(id);
}

function decrementFavorite(adId) {
    const id = parseInt(adId, 10);
    if (!Number.isInteger(id) || id <= 0) return;
    db.prepare(`
        INSERT INTO ad_analytics (ad_id, view_count, favorite_count, updated_at)
        VALUES (?, 0, 0, CURRENT_TIMESTAMP)
        ON CONFLICT(ad_id) DO UPDATE SET
            favorite_count = CASE WHEN favorite_count > 0 THEN favorite_count - 1 ELSE 0 END,
            updated_at = CURRENT_TIMESTAMP
    `).run(id);
}

function getAdStats(adId) {
    const id = parseInt(adId, 10);
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = db.prepare(
        "SELECT ad_id, view_count, favorite_count FROM ad_analytics WHERE ad_id = ?"
    ).get(id);
    return {
        ad_id: id,
        view_count: row ? Number(row.view_count) : 0,
        favorite_count: row ? Number(row.favorite_count) : 0
    };
}

module.exports = {
    ensureAdAnalyticsTable,
    incrementView,
    incrementFavorite,
    decrementFavorite,
    getAdStats
};
