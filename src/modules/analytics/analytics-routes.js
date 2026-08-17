/**
 * Analytics & Intelligence Routes
 *
 * Extracted from server.js (Phase 8.3 — Low-Risk Extraction).
 * Provides market intelligence, market reports, and top intelligence rankings.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const dashboardService = require('../../analytics/dashboard-service');

const router = Router();
const adminAuth = [auth, requireRole('admin')];

async function buildMarketIntelligence(limit = 10) {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const ranking = (column, alias) => pool.query(`SELECT COALESCE(${column}, 'غير محدد') AS name,
        COUNT(*) AS ad_count,
        COALESCE(SUM(views), 0) AS views,
        COALESCE(SUM(favorites + clicks + shares), 0) AS engagement
        FROM ads
        WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)
        GROUP BY COALESCE(${column}, 'غير محدد')
        ORDER BY engagement DESC, views DESC, ad_count DESC
        LIMIT $1`, [safeLimit]).then((result) => ({ [alias]: result.rows }));

    const [summaryResult, brands, advertisers, categories, cities, countries, platforms, productsResult] = await Promise.all([
        pool.query(`SELECT COUNT(*) AS total_ads, COALESCE(SUM(views), 0) AS total_views,
            COALESCE(SUM(favorites + clicks + shares), 0) AS total_engagement,
            COUNT(DISTINCT brand) AS total_brands, COUNT(DISTINCT advertiser_id) AS total_advertisers
            FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)`),
        ranking('brand', 'topBrands'),
        pool.query(`SELECT COALESCE(adv.company_name, a.brand, 'غير محدد') AS name,
            COUNT(*) AS ad_count, COALESCE(SUM(a.views), 0) AS views,
            COALESCE(SUM(a.favorites + a.clicks + a.shares), 0) AS engagement
            FROM ads a LEFT JOIN advertisers adv ON adv.id = a.advertiser_id
            WHERE a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            GROUP BY COALESCE(adv.company_name, a.brand, 'غير محدد')
            ORDER BY engagement DESC, views DESC, ad_count DESC LIMIT $1`, [safeLimit]),
        ranking('category', 'topCategories'),
        ranking('city', 'topCities'),
        ranking('country', 'topCountries'),
        ranking('platform', 'topPlatforms'),
        pool.query(`SELECT p.id, p.name, p.category, b.name AS brand,
            COUNT(pv.id) AS views
            FROM products p
            LEFT JOIN brands b ON b.id = p.brand_id
            LEFT JOIN product_views pv ON pv.product_id = p.id
            GROUP BY p.id
            ORDER BY views DESC, p.id DESC LIMIT $1`, [safeLimit])
    ]);

    return {
        generatedAt: new Date().toISOString(),
        summary: summaryResult.rows[0],
        topBrands: brands.topBrands,
        topProducts: productsResult.rows,
        topAdvertisers: advertisers.rows,
        topCategories: categories.topCategories,
        topCities: cities.topCities,
        topCountries: countries.topCountries,
        topPlatforms: platforms.topPlatforms
    };
}

// GET /api/market-intelligence - Market intelligence dashboard
router.get("/market-intelligence", async (req, res) => {
    try {
        res.json(await buildMarketIntelligence(req.query.limit));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/market-intelligence/report - Generate and save market report
router.get("/market-intelligence/report", async (req, res) => {
    try {
        const report = await buildMarketIntelligence(req.query.limit);
        const savedReport = { title: 'Market Intelligence Report', ...report };
        await pool.query(
            "INSERT INTO market_reports (title, report_type, report_data) VALUES ($1, $2, $3)",
            [savedReport.title, 'market_intelligence', JSON.stringify(savedReport)]
        );
        res.json(savedReport);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-brands - Top brands by ad count
router.get("/intelligence/top-brands", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT brands.name, COUNT(ads.id) AS ads_count
            FROM brands
            LEFT JOIN ads ON ads.brand_id = brands.id
            GROUP BY brands.id, brands.name
            ORDER BY ads_count DESC
            LIMIT 20
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-products - Top products by ad count
router.get("/intelligence/top-products", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT products.name, COUNT(ads.id) AS ads_count
            FROM products
            LEFT JOIN ads ON ads.product_name = products.name
            GROUP BY products.id, products.name
            ORDER BY ads_count DESC
            LIMIT 20
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-cities - Top cities by ad count
router.get("/intelligence/top-cities", async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT city, COUNT(*) AS total_ads
            FROM ads
            GROUP BY city
            ORDER BY total_ads DESC
            LIMIT 20
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Phase 14.5 — Analytics & BI Foundation Endpoints (Admin Only) =====

router.get('/analytics/overview', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getOverviewMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/users', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getUserMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/revenue', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getRevenueMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/ads', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getAdsMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/subscriptions', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getSubscriptionMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/conversions', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getConversionMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/analytics/retention', adminAuth, async (req, res) => {
    try {
        res.json(await dashboardService.getRetentionMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;