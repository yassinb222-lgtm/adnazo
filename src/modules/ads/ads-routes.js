/**
 * Ads Routes
 *
 * Extracted from server.js (Phase 8.5 — Low-Risk Extraction).
 * Provides ad listing and retrieval endpoints.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { ensureAdsMedia } = require('../../placeholder-media');
const { addPremiumFlags } = require('../../premium-badge');
const { incrementView, getAdStats } = require('./ad-analytics');
const { recordRecentlyViewedFromRequest } = require('./recently-viewed-core');

const router = Router();

// Helper: Get advertiser plan map for premium badges
async function getAdvertiserPlans(advertiserIds) {
    if (!advertiserIds || advertiserIds.length === 0) return new Map();
    const uniqueIds = [...new Set(advertiserIds)];
    const placeholders = uniqueIds.map((_, i) => `$${i + 1}`).join(',');
    const result = await pool.query(
        `SELECT s.user_id, sp.name AS plan_name
         FROM subscriptions s
         JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id IN (${placeholders}) AND s.status = 'active'`,
        uniqueIds
    );
    const planMap = new Map();
    result.rows.forEach(row => planMap.set(row.user_id, row.plan_name));
    return planMap;
}

function buildAdsListQuery(queryParams) {
    const { country, city, platform, category, brand, q, sortBy, gender, platform_category, language, id } = queryParams;
    let where = "status = 'active' AND (is_archived IS NULL OR is_archived = false)";
    const values = [];
    let index = 1;

    if (id) {
        where += ` AND id = $${index}`;
        values.push(parseInt(id, 10));
        index += 1;
    }

    if (country) {
        where += ` AND country ILIKE $${index}`;
        values.push(`%${country}%`);
        index += 1;
    }

    if (city) {
        where += ` AND city ILIKE $${index}`;
        values.push(`%${city}%`);
        index += 1;
    }

    if (platform) {
        where += ` AND platform ILIKE $${index}`;
        values.push(`%${platform}%`);
        index += 1;
    }

    if (category) {
        where += ` AND category ILIKE $${index}`;
        values.push(`%${category}%`);
        index += 1;
    }

    if (brand) {
        where += ` AND brand ILIKE $${index}`;
        values.push(`%${brand}%`);
        index += 1;
    }

    if (gender && gender !== 'all') {
        where += ` AND (gender_target = $${index} OR gender_target = 'all' OR gender_target IS NULL)`;
        values.push(gender);
        index += 1;
    }

    if (language && language !== 'all') {
        where += ` AND (language = $${index} OR language IS NULL)`;
        values.push(language);
        index += 1;
    }

    if (q) {
        where += ` AND (LOWER(title) LIKE LOWER($${index}) OR LOWER(description) LIKE LOWER($${index}) OR LOWER(product_name) LIKE LOWER($${index}))`;
        values.push(`%${q}%`);
        index += 1;
    }

    const sortColumns = {
        newest: "CASE WHEN is_featured = 1 THEN 0 ELSE 1 END, id DESC",
        oldest: "CASE WHEN is_featured = 1 THEN 0 ELSE 1 END, id ASC",
        most_viewed: "CASE WHEN is_featured = 1 THEN 0 ELSE 1 END, views DESC",
        most_popular: "CASE WHEN is_featured = 1 THEN 0 ELSE 1 END, favorites DESC"
    };

    const orderBy = sortColumns[sortBy] || sortColumns.newest;

    return { where, values, orderBy, index, platform_category };
}

async function applyPlatformCategoryFilter(where, values, index, platform_category) {
    if (!platform_category) return { where, values, index };

    const platformsResult = await pool.query(
        "SELECT name FROM platforms WHERE name = $1",
        [platform_category]
    );
    const platformNames = platformsResult.rows.map(row => row.name);
    if (platformNames.length === 0) return { where, values, index };

    const placeholders = platformNames.map((_, i) => `$${index + i}`).join(', ');
    return {
        where: `${where} AND platform IN (${placeholders})`,
        values: [...values, ...platformNames],
        index: index + platformNames.length
    };
}

// GET /api/ads/:id/stats - Public ad analytics
router.get("/ads/:id/stats", (req, res) => {
    const adId = parseInt(req.params.id, 10);
    if (!Number.isFinite(adId)) {
        return res.status(400).json({ message: "Invalid ad id" });
    }
    res.json(getAdStats(adId));
});

// GET /api/ads/:id - Get single active ad
router.get("/ads/:id", async (req, res) => {
    try {
        const adId = parseInt(req.params.id, 10);
        if (!Number.isFinite(adId)) {
            return res.status(400).json({ message: "Invalid ad id" });
        }
        const result = await pool.query(
            "SELECT * FROM ads WHERE id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)",
            [adId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }
        try { incrementView(adId); } catch (_) { /* analytics must not break ad fetch */ }
        try { recordRecentlyViewedFromRequest(req, adId); } catch (_) { /* history must not break ad fetch */ }
        res.json(ensureAdsMedia(result.rows[0]));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/ads - List active ads with filters
router.get("/ads", async (req, res) => {
    try {
        const { page, limit: limitParam, view, platform_category, ...rest } = req.query;
        let { where, values, orderBy, index } = buildAdsListQuery({ ...rest, platform_category });
        ({ where, values, index } = await applyPlatformCategoryFilter(where, values, index, platform_category));

        const pageValue = page != null ? Math.max(parseInt(page, 10) || 1, 1) : 1;
        const limitValue = Math.min(Math.max(parseInt(limitParam, 10) || 20, 1), 50);
        const offset = (pageValue - 1) * limitValue;
        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM ads WHERE ${where}`,
            values
        );
        const total = countResult.rows[0]?.total || 0;
        const listResult = await pool.query(
            `SELECT * FROM ads WHERE ${where} ORDER BY ${orderBy} LIMIT $${index} OFFSET $${index + 1}`,
            [...values, limitValue, offset]
        );
        return res.json({
            ads: ensureAdsMedia(listResult.rows),
            total,
            page: pageValue,
            limit: limitValue,
            hasMore: pageValue * limitValue < total
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/featured-ads - Get featured ads with premium flags
router.get("/featured-ads", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
        const result = await pool.query(
            `SELECT * FROM ads
             WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)
             ORDER BY favorites DESC, views DESC
             LIMIT $1`,
            [limit]
        );
        const ads = ensureAdsMedia(result.rows);
        const planMap = await getAdvertiserPlans(ads.map(a => a.advertiser_id));
        addPremiumFlags(ads, planMap);
        res.json(ads);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;