/**
 * Advertiser Dashboard Core (Phase 7.6)
 * GET /api/dashboard/overview
 * GET /api/dashboard/ads
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { isCurrentAdmin } = require("../../middleware/require-current-admin");

const router = Router();

function parsePagination(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function adsScope(userId) {
    if (isCurrentAdmin(userId)) {
        return { where: "", params: [] };
    }
    return { where: "WHERE ads.advertiser_id = ?", params: [userId] };
}

// GET /api/dashboard/overview
router.get("/dashboard/overview", auth, (req, res) => {
    try {
        const { where, params } = adsScope(req.user.id);
        const counts = db.prepare(
            `SELECT
                COUNT(*) AS total_ads,
                SUM(CASE WHEN ads.status = 'active' THEN 1 ELSE 0 END) AS active_ads,
                SUM(CASE WHEN ads.status IN ('pending', 'pending_review', 'draft') THEN 1 ELSE 0 END) AS pending_ads,
                SUM(CASE WHEN ads.status = 'sold' THEN 1 ELSE 0 END) AS sold_ads
             FROM ads
             ${where}`
        ).get(...params);
        const metrics = db.prepare(
            `SELECT
                COALESCE(SUM(ad_analytics.view_count), 0) AS total_views,
                COALESCE(SUM(ad_analytics.favorite_count), 0) AS total_favorites
             FROM ads
             LEFT JOIN ad_analytics ON ad_analytics.ad_id = ads.id
             ${where}`
        ).get(...params);
        res.json({
            total_ads: Number(counts.total_ads || 0),
            active_ads: Number(counts.active_ads || 0),
            pending_ads: Number(counts.pending_ads || 0),
            sold_ads: Number(counts.sold_ads || 0),
            total_views: Number(metrics.total_views || 0),
            total_favorites: Number(metrics.total_favorites || 0)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/dashboard/ads
router.get("/dashboard/ads", auth, (req, res) => {
    try {
        const { limit, offset } = parsePagination(req.query || {});
        const { where, params } = adsScope(req.user.id);
        const total = db.prepare(`SELECT COUNT(*) AS c FROM ads ${where}`).get(...params).c;
        const rows = db.prepare(
            `SELECT
                ads.id,
                ads.title,
                ads.status,
                ads.created_at,
                COALESCE(ad_analytics.view_count, 0) AS view_count,
                COALESCE(ad_analytics.favorite_count, 0) AS favorite_count
             FROM ads
             LEFT JOIN ad_analytics ON ad_analytics.ad_id = ads.id
             ${where}
             ORDER BY ads.created_at DESC, ads.id DESC
             LIMIT ? OFFSET ?`
        ).all(...params, limit, offset);
        res.json({
            ads: rows.map((row) => ({
                id: row.id,
                title: row.title,
                status: row.status,
                view_count: Number(row.view_count || 0),
                favorite_count: Number(row.favorite_count || 0),
                created_at: row.created_at
            })),
            total: Number(total || 0),
            limit,
            offset
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
