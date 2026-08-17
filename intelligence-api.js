const express = require("express");
const pool = require("./db");

const router = express.Router();

// ===== Helper Functions =====

async function getMarketOverview() {
    try {
        const [adsResult, brandsResult, productsResult, advertisersResult] = await Promise.all([
            pool.query(`SELECT COUNT(*) AS total_ads, 
                        COUNT(DISTINCT brand_id) AS unique_brands,
                        COUNT(DISTINCT category) AS unique_categories,
                        COUNT(DISTINCT country) AS countries,
                        COUNT(DISTINCT city) AS cities,
                        SUM(views) AS total_views,
                        SUM(clicks) AS total_clicks,
                        SUM(favorites) AS total_favorites,
                        SUM(shares) AS total_shares
                        FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)`),
            pool.query("SELECT COUNT(*) AS total_brands FROM brands"),
            pool.query("SELECT COUNT(*) AS total_products FROM products WHERE status = 'active'"),
            pool.query("SELECT COUNT(*) AS total_advertisers FROM advertisers")
        ]);

        return {
            totalAds: parseInt(adsResult.rows[0].total_ads) || 0,
            totalBrands: parseInt(brandsResult.rows[0].total_brands) || 0,
            totalProducts: parseInt(productsResult.rows[0].total_products) || 0,
            totalAdvertisers: parseInt(advertisersResult.rows[0].total_advertisers) || 0,
            totalViews: parseInt(adsResult.rows[0].total_views) || 0,
            totalClicks: parseInt(adsResult.rows[0].total_clicks) || 0,
            totalFavorites: parseInt(adsResult.rows[0].total_favorites) || 0,
            totalShares: parseInt(adsResult.rows[0].total_shares) || 0,
            uniqueBrands: parseInt(adsResult.rows[0].unique_brands) || 0,
            uniqueCategories: parseInt(adsResult.rows[0].unique_categories) || 0,
            countries: parseInt(adsResult.rows[0].countries) || 0,
            cities: parseInt(adsResult.rows[0].cities) || 0
        };
    } catch (err) {
        console.error("Error getting market overview:", err);
        return null;
    }
}

async function getTopBrands(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                b.id,
                b.name,
                b.logo_url,
                b.website_url,
                b.country,
                COUNT(a.id) AS total_ads,
                COALESCE(SUM(a.views), 0) AS total_views,
                COALESCE(SUM(a.clicks), 0) AS total_clicks,
                COALESCE(SUM(a.favorites), 0) AS total_favorites,
                COALESCE(SUM(a.shares), 0) AS total_shares,
                COUNT(DISTINCT a.advertiser_id) AS advertiser_count,
                COUNT(DISTINCT a.category) AS category_count,
                COUNT(DISTINCT a.country) AS country_count,
                COUNT(DISTINCT a.city) AS city_count,
                MAX(a.created_at) AS last_ad_date
            FROM brands b
            LEFT JOIN ads a ON a.brand_id = b.id AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            GROUP BY b.id, b.name, b.logo_url, b.website_url, b.country
            ORDER BY total_views DESC, total_ads DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting top brands:", err);
        return [];
    }
}

async function getFastestGrowingBrands(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                b.id,
                b.name,
                b.logo_url,
                b.website_url,
                b.country,
                COUNT(a.id) AS total_ads,
                COALESCE(SUM(a.views), 0) AS total_views,
                COALESCE(SUM(a.clicks), 0) AS total_clicks,
                COUNT(DISTINCT a.advertiser_id) AS advertiser_count,
                MAX(a.created_at) AS last_ad_date,
                COUNT(CASE WHEN a.created_at >= datetime('now', '-30 days') THEN 1 END) AS recent_ads_count
            FROM brands b
            LEFT JOIN ads a ON a.brand_id = b.id AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            GROUP BY b.id, b.name, b.logo_url, b.website_url, b.country
            ORDER BY recent_ads_count DESC, total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting fastest growing brands:", err);
        return [];
    }
}

async function getMostViewedBrands(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                b.id,
                b.name,
                b.logo_url,
                b.website_url,
                b.country,
                COUNT(a.id) AS total_ads,
                COALESCE(SUM(a.views), 0) AS total_views,
                COALESCE(SUM(a.clicks), 0) AS total_clicks,
                COALESCE(SUM(a.favorites), 0) AS total_favorites,
                COALESCE(SUM(a.shares), 0) AS total_shares,
                COUNT(DISTINCT a.advertiser_id) AS advertiser_count
            FROM brands b
            LEFT JOIN ads a ON a.brand_id = b.id AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            GROUP BY b.id, b.name, b.logo_url, b.website_url, b.country
            ORDER BY total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting most viewed brands:", err);
        return [];
    }
}

async function getMostActiveAdvertisers(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                u.id,
                u.full_name,
                u.email,
                u.role,
                u.created_at,
                COUNT(a.id) AS total_ads,
                COALESCE(SUM(a.views), 0) AS total_views,
                COALESCE(SUM(a.clicks), 0) AS total_clicks,
                COALESCE(SUM(a.favorites), 0) AS total_favorites,
                COALESCE(SUM(a.shares), 0) AS total_shares,
                COUNT(DISTINCT a.brand_id) AS brands_count,
                COUNT(DISTINCT a.category) AS categories_count,
                COUNT(DISTINCT a.country) AS countries_count,
                MAX(a.created_at) AS last_ad_date
            FROM users u
            LEFT JOIN ads a ON a.advertiser_id = u.id AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            WHERE u.role = 'advertiser' OR u.id IN (SELECT DISTINCT advertiser_id FROM ads)
            GROUP BY u.id, u.full_name, u.email, u.role, u.created_at
            ORDER BY total_ads DESC, total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting most active advertisers:", err);
        return [];
    }
}

async function getTopCitiesByAds(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                city,
                country,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COALESCE(SUM(favorites), 0) AS total_favorites,
                COUNT(DISTINCT brand_id) AS brands_count,
                COUNT(DISTINCT advertiser_id) AS advertisers_count,
                COUNT(DISTINCT category) AS categories_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND city IS NOT NULL
            GROUP BY city, country
            ORDER BY total_ads DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting top cities by ads:", err);
        return [];
    }
}

async function getTopCitiesByViews(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                city,
                country,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COALESCE(SUM(favorites), 0) AS total_favorites,
                COUNT(DISTINCT brand_id) AS brands_count,
                COUNT(DISTINCT advertiser_id) AS advertisers_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND city IS NOT NULL
            GROUP BY city, country
            ORDER BY total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting top cities by views:", err);
        return [];
    }
}

async function getTopCitiesByAdvertisers(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                city,
                country,
                COUNT(DISTINCT advertiser_id) AS advertisers_count,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COUNT(DISTINCT brand_id) AS brands_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND city IS NOT NULL
            GROUP BY city, country
            ORDER BY advertisers_count DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting top cities by advertisers:", err);
        return [];
    }
}

async function getTopCategories(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                category,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COALESCE(SUM(favorites), 0) AS total_favorites,
                COALESCE(SUM(shares), 0) AS total_shares,
                COUNT(DISTINCT brand_id) AS brands_count,
                COUNT(DISTINCT advertiser_id) AS advertisers_count,
                COUNT(DISTINCT country) AS countries_count,
                COUNT(DISTINCT city) AS cities_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND category IS NOT NULL
            GROUP BY category
            ORDER BY total_ads DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting top categories:", err);
        return [];
    }
}

async function getFastestGrowingCategories(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                category,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COUNT(DISTINCT brand_id) AS brands_count,
                COUNT(DISTINCT advertiser_id) AS advertisers_count,
                COUNT(CASE WHEN created_at >= datetime('now', '-30 days') THEN 1 END) AS recent_ads_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND category IS NOT NULL
            GROUP BY category
            ORDER BY recent_ads_count DESC, total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting fastest growing categories:", err);
        return [];
    }
}

async function getMostViewedCategories(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                category,
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COALESCE(SUM(favorites), 0) AS total_favorites,
                COALESCE(SUM(shares), 0) AS total_shares,
                COUNT(DISTINCT brand_id) AS brands_count,
                COUNT(DISTINCT advertiser_id) AS advertisers_count
            FROM ads
            WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND category IS NOT NULL
            GROUP BY category
            ORDER BY total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting most viewed categories:", err);
        return [];
    }
}

async function getPlatformPerformance() {
    try {
        const platforms = ['facebook', 'instagram', 'tiktok', 'youtube', 'snapchat', 'linkedin', 'x'];
        const results = [];

        for (const platform of platforms) {
            const platformResult = await pool.query(`
                SELECT 
                    COUNT(*) AS total_ads,
                    COALESCE(SUM(views), 0) AS total_views,
                    COALESCE(SUM(clicks), 0) AS total_clicks,
                    COALESCE(SUM(favorites), 0) AS total_favorites,
                    COALESCE(SUM(shares), 0) AS total_shares,
                    COUNT(DISTINCT advertiser_id) AS advertisers_count,
                    COUNT(DISTINCT brand_id) AS brands_count,
                    COUNT(DISTINCT category) AS categories_count,
                    AVG(CASE WHEN views > 0 THEN (clicks * 100.0 / views) ELSE 0 END) AS avg_ctr
                FROM ads
                WHERE status = 'active' 
                AND (is_archived IS NULL OR is_archived = false) 
                AND platform = $1
            `, [platform]);

            if (platformResult.rows.length > 0) {
                results.push({
                    platform: platform,
                    ...platformResult.rows[0]
                });
            }
        }

        return results;
    } catch (err) {
        console.error("Error getting platform performance:", err);
        return [];
    }
}

async function getTrendingProducts(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                p.id,
                p.name,
                p.description,
                p.category,
                p.image_url,
                p.price,
                p.currency,
                b.name AS brand_name,
                b.logo_url AS brand_logo,
                COUNT(pv.id) AS view_count,
                COUNT(pf.id) AS favorite_count,
                COUNT(a.id) AS ad_count,
                MAX(a.created_at) AS last_ad_date
            FROM products p
            LEFT JOIN brands b ON b.id = p.brand_id
            LEFT JOIN product_views pv ON pv.product_id = p.id
            LEFT JOIN product_favorites pf ON pf.product_id = p.id
            LEFT JOIN ads a ON a.product_name = p.name AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            WHERE p.status = 'active'
            GROUP BY p.id, p.name, p.description, p.category, p.image_url, p.price, p.currency, b.name, b.logo_url
            ORDER BY view_count DESC, favorite_count DESC, ad_count DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting trending products:", err);
        return [];
    }
}

async function getTrendingBrands(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT 
                b.id,
                b.name,
                b.logo_url,
                b.website_url,
                b.country,
                COUNT(a.id) AS total_ads,
                COALESCE(SUM(a.views), 0) AS total_views,
                COALESCE(SUM(a.clicks), 0) AS total_clicks,
                COALESCE(SUM(a.favorites), 0) AS total_favorites,
                COUNT(DISTINCT a.advertiser_id) AS advertiser_count,
                COUNT(DISTINCT a.category) AS category_count,
                MAX(a.created_at) AS last_ad_date,
                COUNT(CASE WHEN a.created_at >= datetime('now', '-7 days') THEN 1 END) AS weekly_ads
            FROM brands b
            LEFT JOIN ads a ON a.brand_id = b.id AND a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
            GROUP BY b.id, b.name, b.logo_url, b.website_url, b.country
            ORDER BY weekly_ads DESC, total_views DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting trending brands:", err);
        return [];
    }
}

async function getTrendingKeywords(limit = 20) {
    try {
        const result = await pool.query(`
            SELECT keyword AS keyword, searches_count AS count
            FROM trending_searches
            WHERE TRIM(keyword) <> ''
            ORDER BY searches_count DESC, id DESC
            LIMIT $1
        `, [limit]);

        return result.rows;
    } catch (err) {
        console.error("Error getting trending keywords:", err);
        return [];
    }
}

async function getAdvertiserInsights(advertiserId) {
    try {
        const [adsResult, viewsResult, clicksResult, favoritesResult, sharesResult] = await Promise.all([
            pool.query(`SELECT COUNT(*) AS total_ads, 
                        COUNT(DISTINCT brand_id) AS brands,
                        COUNT(DISTINCT category) AS categories,
                        COUNT(DISTINCT country) AS countries,
                        COUNT(DISTINCT city) AS cities
                        FROM ads WHERE advertiser_id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId]),
            pool.query(`SELECT COALESCE(SUM(views), 0) AS total_views, 
                        COALESCE(AVG(views), 0) AS avg_views,
                        COUNT(*) AS total_records
                        FROM ads WHERE advertiser_id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId]),
            pool.query(`SELECT COALESCE(SUM(clicks), 0) AS total_clicks,
                        COALESCE(AVG(clicks), 0) AS avg_clicks
                        FROM ads WHERE advertiser_id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId]),
            pool.query(`SELECT COALESCE(SUM(favorites), 0) AS total_favorites,
                        COALESCE(AVG(favorites), 0) AS avg_favorites
                        FROM ads WHERE advertiser_id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId]),
            pool.query(`SELECT COALESCE(SUM(shares), 0) AS total_shares,
                        COALESCE(AVG(shares), 0) AS avg_shares
                        FROM ads WHERE advertiser_id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId])
        ]);

        const totalViews = parseInt(viewsResult.rows[0].total_views) || 0;
        const totalClicks = parseInt(clicksResult.rows[0].total_clicks) || 0;
        const ctr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(2) : 0;

        // Calculate growth rate (ads created in last 30 days vs previous 30 days)
        const [recentAds, previousAds] = await Promise.all([
            pool.query(`SELECT COUNT(*) AS count FROM ads 
                       WHERE advertiser_id = $1 
                       AND created_at >= datetime('now', '-30 days')
                       AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId]),
            pool.query(`SELECT COUNT(*) AS count FROM ads 
                       WHERE advertiser_id = $1 
                       AND created_at >= datetime('now', '-60 days') 
                       AND created_at < datetime('now', '-30 days')
                       AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`, [advertiserId])
        ]);

        const recentCount = parseInt(recentAds.rows[0].count) || 0;
        const previousCount = parseInt(previousAds.rows[0].count) || 0;
        const growthRate = previousCount > 0 ? (((recentCount - previousCount) / previousCount) * 100).toFixed(2) : (recentCount > 0 ? 100 : 0);

        return {
            totalAds: parseInt(adsResult.rows[0].total_ads) || 0,
            brands: parseInt(adsResult.rows[0].brands) || 0,
            categories: parseInt(adsResult.rows[0].categories) || 0,
            countries: parseInt(adsResult.rows[0].countries) || 0,
            cities: parseInt(adsResult.rows[0].cities) || 0,
            totalViews,
            totalClicks,
            totalFavorites: parseInt(favoritesResult.rows[0].total_favorites) || 0,
            totalShares: parseInt(sharesResult.rows[0].total_shares) || 0,
            avgViews: Math.round(parseFloat(viewsResult.rows[0].avg_views) || 0),
            avgClicks: Math.round(parseFloat(clicksResult.rows[0].avg_clicks) || 0),
            avgFavorites: Math.round(parseFloat(favoritesResult.rows[0].avg_favorites) || 0),
            avgShares: Math.round(parseFloat(sharesResult.rows[0].avg_shares) || 0),
            ctr: parseFloat(ctr),
            growthRate: parseFloat(growthRate),
            recentAdsCount: recentCount,
            previousAdsCount: previousCount
        };
    } catch (err) {
        console.error("Error getting advertiser insights:", err);
        return null;
    }
}

async function getAdminAnalytics() {
    try {
        const [dailyGrowth, monthlyGrowth, revenueGrowth, userGrowth] = await Promise.all([
            // Daily growth - last 7 days
            pool.query(`
                SELECT 
                    date(created_at) AS date,
                    COUNT(*) AS new_ads,
                    COUNT(DISTINCT advertiser_id) AS new_advertisers
                FROM ads
                WHERE created_at >= datetime('now', '-7 days')
                GROUP BY date(created_at)
                ORDER BY date DESC
            `),
            // Monthly growth - last 12 months
            pool.query(`
                SELECT 
                    strftime('%Y-%m', created_at) AS month,
                    COUNT(*) AS new_ads,
                    COUNT(DISTINCT advertiser_id) AS new_advertisers,
                    COUNT(DISTINCT brand_id) AS new_brands
                FROM ads
                WHERE created_at >= datetime('now', '-12 months')
                GROUP BY strftime('%Y-%m', created_at)
                ORDER BY month DESC
            `),
            // Revenue growth
            pool.query(`
                SELECT 
                    strftime('%Y-%m', created_at) AS month,
                    COALESCE(SUM(amount), 0) AS revenue,
                    COUNT(*) AS transactions
                FROM payments
                WHERE status = 'completed' AND created_at >= datetime('now', '-12 months')
                GROUP BY strftime('%Y-%m', created_at)
                ORDER BY month DESC
            `),
            // User growth
            pool.query(`
                SELECT 
                    strftime('%Y-%m', created_at) AS month,
                    COUNT(*) AS new_users,
                    COUNT(CASE WHEN role = 'advertiser' THEN 1 END) AS new_advertisers
                FROM users
                WHERE created_at >= datetime('now', '-12 months')
                GROUP BY strftime('%Y-%m', created_at)
                ORDER BY month DESC
            `)
        ]);

        return {
            dailyGrowth: dailyGrowth.rows,
            monthlyGrowth: monthlyGrowth.rows,
            revenueGrowth: revenueGrowth.rows,
            userGrowth: userGrowth.rows
        };
    } catch (err) {
        console.error("Error getting admin analytics:", err);
        return null;
    }
}

// ===== API Endpoints =====

// GET /api/intelligence/dashboard
router.get("/dashboard", async (req, res) => {
    try {
        const overview = await getMarketOverview();
        const topBrands = await getTopBrands(10);
        const topCategories = await getTopCategories(10);
        const topCities = await getTopCitiesByAds(10);
        const platformPerformance = await getPlatformPerformance();
        const trendingProducts = await getTrendingProducts(10);
        const trendingBrands = await getTrendingBrands(10);
        const trendingKeywords = await getTrendingKeywords(10);

        res.json({
            overview,
            topBrands,
            topCategories,
            topCities,
            platformPerformance,
            trendingProducts,
            trendingBrands,
            trendingKeywords
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/trends
router.get("/trends", async (req, res) => {
    try {
        const trendingProducts = await getTrendingProducts(20);
        const trendingBrands = await getTrendingBrands(20);
        const trendingKeywords = await getTrendingKeywords(20);
        const fastestGrowingCategories = await getFastestGrowingCategories(20);
        const fastestGrowingBrands = await getFastestGrowingBrands(20);

        res.json({
            trendingProducts,
            trendingBrands,
            trendingKeywords,
            fastestGrowingCategories,
            fastestGrowingBrands
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-brands
router.get("/top-brands", async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const type = req.query.type || 'all'; // all, most_viewed, fastest_growing, most_active

        let brands = [];
        switch (type) {
            case 'most_viewed':
                brands = await getMostViewedBrands(limit);
                break;
            case 'fastest_growing':
                brands = await getFastestGrowingBrands(limit);
                break;
            case 'most_active':
                const advertisers = await getMostActiveAdvertisers(limit);
                brands = advertisers.map(a => ({
                    ...a,
                    name: a.full_name || a.company_name,
                    type: 'advertiser'
                }));
                break;
            default:
                brands = await getTopBrands(limit);
        }

        res.json({ brands, type });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-products
router.get("/top-products", async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const products = await getTrendingProducts(limit);

        res.json({ products });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-categories
router.get("/top-categories", async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const type = req.query.type || 'all'; // all, most_viewed, fastest_growing

        let categories = [];
        switch (type) {
            case 'most_viewed':
                categories = await getMostViewedCategories(limit);
                break;
            case 'fastest_growing':
                categories = await getFastestGrowingCategories(limit);
                break;
            default:
                categories = await getTopCategories(limit);
        }

        res.json({ categories, type });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/top-cities
router.get("/top-cities", async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const type = req.query.type || 'all'; // all, by_ads, by_views, by_advertisers

        let cities = [];
        switch (type) {
            case 'by_ads':
                cities = await getTopCitiesByAds(limit);
                break;
            case 'by_views':
                cities = await getTopCitiesByViews(limit);
                break;
            case 'by_advertisers':
                cities = await getTopCitiesByAdvertisers(limit);
                break;
            default:
                cities = await getTopCitiesByAds(limit);
        }

        res.json({ cities, type });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/platforms
router.get("/platforms", async (req, res) => {
    try {
        const platformPerformance = await getPlatformPerformance();

        res.json({ platforms: platformPerformance });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/reports
router.get("/reports", async (req, res) => {
    try {
        const reportType = req.query.type || 'market_overview';
        const format = req.query.format || 'json'; // json, csv, pdf, excel

        let reportData = {};

        switch (reportType) {
            case 'market_overview':
                reportData = {
                    overview: await getMarketOverview(),
                    topBrands: await getTopBrands(50),
                    topCategories: await getTopCategories(50),
                    topCities: await getTopCitiesByAds(50),
                    platformPerformance: await getPlatformPerformance()
                };
                break;
            case 'competitor_analysis':
                reportData = {
                    topBrands: await getTopBrands(50),
                    fastestGrowingBrands: await getFastestGrowingBrands(50),
                    mostViewedBrands: await getMostViewedBrands(50),
                    mostActiveAdvertisers: await getMostActiveAdvertisers(50)
                };
                break;
            case 'trends':
                reportData = {
                    trendingProducts: await getTrendingProducts(50),
                    trendingBrands: await getTrendingBrands(50),
                    trendingKeywords: await getTrendingKeywords(50),
                    fastestGrowingCategories: await getFastestGrowingCategories(50)
                };
                break;
            case 'geographic':
                reportData = {
                    topCitiesByAds: await getTopCitiesByAds(50),
                    topCitiesByViews: await getTopCitiesByViews(50),
                    topCitiesByAdvertisers: await getTopCitiesByAdvertisers(50)
                };
                break;
            default:
                return res.status(400).json({ error: "Invalid report type" });
        }

        // Generate report based on format
        if (format === 'csv') {
            // Convert to CSV format
            const csv = convertToCSV(reportData);
            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename=${reportType}_${Date.now()}.csv`);
            return res.send(csv);
        } else if (format === 'json') {
            res.json({
                reportType,
                generatedAt: new Date().toISOString(),
                data: reportData
            });
        } else {
            // For PDF and Excel, return JSON with download URL
            res.json({
                reportType,
                format,
                generatedAt: new Date().toISOString(),
                downloadUrl: `/api/intelligence/reports/download?type=${reportType}&format=${format}&timestamp=${Date.now()}`,
                data: reportData
            });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/reports/download
router.get("/reports/download", async (req, res) => {
    try {
        const reportType = req.query.type || 'market_overview';
        const format = req.query.format || 'json';

        // In a production environment, this would generate actual PDF/Excel files
        // For now, we'll return JSON with appropriate headers
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename=${reportType}_${Date.now()}.${format}`);

        res.json({
            message: "Report generation endpoint",
            reportType,
            format,
            note: "In production, this would download a generated file"
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/advertiser/:id/insights
router.get("/advertiser/:id/insights", async (req, res) => {
    try {
        const advertiserId = parseInt(req.params.id);
        const insights = await getAdvertiserInsights(advertiserId);

        if (!insights) {
            return res.status(404).json({ error: "Advertiser not found" });
        }

        res.json({ advertiserId, insights });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/intelligence/admin/analytics
router.get("/admin/analytics", async (req, res) => {
    try {
        const analytics = await getAdminAnalytics();

        if (!analytics) {
            return res.status(500).json({ error: "Failed to generate analytics" });
        }

        res.json(analytics);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper function to convert data to CSV
function convertToCSV(data) {
    let csv = '';

    // Helper to flatten object
    const flattenObject = (obj, prefix = '') => {
        return Object.keys(obj).reduce((acc, key) => {
            const value = obj[key];
            if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
                return { ...acc, ...flattenObject(value, `${prefix}${key}_`) };
            } else if (Array.isArray(value)) {
                return acc;
            } else {
                return { ...acc, [`${prefix}${key}`]: value };
            }
        }, {});
    };

    // Process each section
    for (const [section, items] of Object.entries(data)) {
        if (Array.isArray(items) && items.length > 0) {
            csv += `\n${section.toUpperCase()}\n`;
            const flattened = items.map(item => flattenObject(item));
            const headers = Object.keys(flattened[0]);
            csv += headers.join(',') + '\n';
            
            for (const item of flattened) {
                const values = headers.map(header => {
                    const value = item[header];
                    return typeof value === 'string' ? `"${value}"` : value;
                });
                csv += values.join(',') + '\n';
            }
        }
    }

    return csv;
}

module.exports = router;