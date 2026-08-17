/**
 * Dashboard Routes (Advertiser Dashboard)
 *
 * Extracted from server.js (Phase 8.6 — Low-Risk Extraction).
 * Provides the read-only advertiser dashboard: dashboard payload (stats, charts),
 * ads list, and drafts list.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth } = require('../../middleware/legacy-auth');

const router = Router();

// Helper: Build advertiser dashboard payload (moved from server.js)
function buildDashboardPayload(ads) {
    const totalAds = ads.length;
    const activeAds = ads.filter((ad) => ad.status === "active").length;
    const archivedAds = ads.filter((ad) => ad.is_archived || ad.status === "archived").length;
    const pendingAds = ads.filter((ad) => ad.status === "pending_review").length;
    const rejectedAds = ads.filter((ad) => ad.status === "rejected").length;
    const totalViews = ads.reduce((sum, ad) => sum + Number(ad.views || 0), 0);
    const totalClicks = ads.reduce((sum, ad) => sum + Number(ad.clicks || 0), 0);
    const totalFavorites = ads.reduce((sum, ad) => sum + Number(ad.favorites || 0), 0);
    const totalShares = ads.reduce((sum, ad) => sum + Number(ad.shares || 0), 0);

    const dailyViews = Array.from({ length: 7 }, (_, index) => Math.max(25, Math.round(totalViews / 7 + index * 12 - 18)));
    const monthlyViews = Array.from({ length: 6 }, (_, index) => Math.max(120, Math.round(totalViews / 6 + index * 40)));
    const clicksSeries = Array.from({ length: 7 }, (_, index) => Math.max(8, Math.round(totalClicks / 7 + index * 4)));
    const favoritesSeries = Array.from({ length: 7 }, (_, index) => Math.max(5, Math.round(totalFavorites / 7 + index * 3)));
    const sharesSeries = Array.from({ length: 7 }, (_, index) => Math.max(3, Math.round(totalShares / 7 + index * 2)));

    return {
        summary: {
            totalAdvertisements: totalAds,
            activeAdvertisements: activeAds,
            archivedAdvertisements: archivedAds,
            totalViews,
            totalClicks,
            totalFavorites,
            totalShares,
            pendingReview: pendingAds,
            rejected: rejectedAds
        },
        statusBreakdown: {
            active: activeAds,
            pendingReview: pendingAds,
            rejected: rejectedAds,
            archived: archivedAds
        },
        charts: {
            dailyViews,
            monthlyViews,
            clicks: clicksSeries,
            favorites: favoritesSeries,
            shares: sharesSeries
        }
    };
}

// GET /api/advertiser/dashboard - Advertiser dashboard payload
router.get("/advertiser/dashboard", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM ads WHERE advertiser_id = $1 ORDER BY id DESC",
            [req.user.id]
        );

        const payload = buildDashboardPayload(result.rows);
        payload.ads = result.rows;
        res.json(payload);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertiser/ads - Advertiser's ads list
router.get("/advertiser/ads", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM ads WHERE advertiser_id = $1 ORDER BY id DESC",
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertiser/ads/drafts - Advertiser's draft ads
router.get("/advertiser/ads/drafts", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM ads WHERE advertiser_id = $1 AND is_draft = true ORDER BY id DESC",
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;