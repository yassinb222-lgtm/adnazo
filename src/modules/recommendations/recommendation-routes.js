/**
 * Recommendation Engine Routes
 *
 * Extracted from server.js (Phase 8.1 — Low-Risk Extraction).
 * Provides similar-ads/products, related-brands, trending, personalized
 * recommendations, recommendation feed, tracking, feedback, and analytics.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth } = require('../../middleware/legacy-auth');
const { ensureAdsMedia, ensureProductsMedia } = require('../../placeholder-media');
const {
    getSimilarAdsByScore,
    getSimilarProductsByScore,
    getRelatedBrands,
    getPersonalizedRecommendations
} = require('../../discovery-utils');
const recommendationService = require('../../ai/recommendation-service');
const trendingEngine = require('../../ai/trending-engine');
const eventCollector = require('../../ai/event-collector');

const router = Router();

// ===== Phase 14.3 — AI Recommendation Foundation Endpoints =====

// GET /api/recommendations/personalized — AI-powered personalized ads
router.get("/recommendations/personalized", auth, async (req, res) => {
    try {
        const { limit } = req.query;
        const ads = await recommendationService.getPersonalizedAds(req.user.id, limit);
        res.json({ ads, count: ads.length, type: 'personalized' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/trending-ads — AI trending ads (period: daily|weekly)
// Note: Existing /recommendations/trending preserved below; this is the dedicated AI endpoint.
router.get("/recommendations/trending-ads", async (req, res) => {
    try {
        const { limit, period = 'daily' } = req.query;
        const ads = await recommendationService.getTrendingAds(limit, period);
        res.json({ ads, count: ads.length, type: 'trending', period });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/similar/:adId — AI similar ads
router.get("/recommendations/similar/:adId", async (req, res) => {
    try {
        const { adId } = req.params;
        const { limit } = req.query;
        const result = await recommendationService.getSimilarAds(adId, limit);
        if (!result) {
            return res.status(404).json({ message: "Ad not found" });
        }
        res.json({
            sourceAd: result.sourceAd,
            similar: result.similar,
            count: result.similar.length,
            type: 'similar'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/popular — Popular ads by engagement
router.get("/recommendations/popular", async (req, res) => {
    try {
        const { limit } = req.query;
        const ads = await recommendationService.getPopularAds(limit);
        res.json({ ads, count: ads.length, type: 'popular' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/new — Newest active ads
router.get("/recommendations/new", async (req, res) => {
    try {
        const { limit } = req.query;
        const ads = await recommendationService.getNewAds(limit);
        res.json({ ads, count: ads.length, type: 'new' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/trends/categories — Category trend breakdown
router.get("/recommendations/trends/categories", async (req, res) => {
    try {
        const { period = 'daily', limit = 10 } = req.query;
        const trends = await trendingEngine.getCategoryTrends(period, parseInt(limit, 10) || 10);
        res.json({ trends, period });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/trends/countries — Country trend breakdown
router.get("/recommendations/trends/countries", async (req, res) => {
    try {
        const { period = 'daily', limit = 10 } = req.query;
        const trends = await trendingEngine.getCountryTrends(period, parseInt(limit, 10) || 10);
        res.json({ trends, period });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/recommendations/track-event — Track recommendation events
router.post("/recommendations/track-event", async (req, res) => {
    try {
        const { eventType, adId, userId, context } = req.body || {};
        if (!eventType || !adId) {
            return res.status(400).json({ message: "eventType and adId are required" });
        }
        const uid = req.user?.id || userId || null;
        if (eventType === 'view') {
            eventCollector.trackAdView(adId, uid, context);
        } else if (eventType === 'click') {
            eventCollector.trackAdClick(adId, uid, context);
        } else {
            eventCollector.track(eventType, { userId: uid, itemId: adId, itemType: 'ad', context });
        }
        await eventCollector.flush();
        res.json({ message: "Event tracked", eventType, adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/ads - Similar ads recommendations
router.get("/recommendations/ads", async (req, res) => {
    try {
        const { ad_id, limit = 6 } = req.query;
        const limitValue = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 20);

        if (ad_id) {
            const adResult = await pool.query("SELECT * FROM ads WHERE id = $1", [ad_id]);
            if (adResult.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
            const currentAd = adResult.rows[0];
            const allAds = await pool.query("SELECT * FROM ads WHERE status = 'active' AND id != $1", [ad_id]);
            const similar = getSimilarAdsByScore(allAds.rows, currentAd, limitValue);
            return res.json(similar);
        }

        // Trending ads if no ad_id
        const result = await pool.query(
            "SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) ORDER BY views DESC, favorites DESC LIMIT $1",
            [limitValue]
        );
        res.json(ensureAdsMedia(result.rows));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/recommendations/products - Similar products recommendations
router.get("/recommendations/products", async (req, res) => {
    try {
        const { product_id, limit = 6 } = req.query;
        const limitValue = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 20);

        if (product_id) {
            const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [product_id]);
            if (productResult.rows.length === 0) return res.status(404).json({ message: "Product not found" });
            const currentProduct = productResult.rows[0];
            const allProducts = await pool.query("SELECT * FROM products WHERE id != $1", [product_id]);
            const similar = getSimilarProductsByScore(allProducts.rows, currentProduct, limitValue);
            return res.json(similar);
        }

        const result = await pool.query("SELECT * FROM products ORDER BY id DESC LIMIT $1", [limitValue]);
        res.json(ensureProductsMedia(result.rows));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get up to 12 other ads from the same category.
router.get("/ads/:id/similar", async (req, res) => {
    try {
        const { id: adId } = req.params;
        const adResult = await pool.query("SELECT * FROM ads WHERE id = $1", [adId]);

        if (adResult.rows.length === 0) {
            return res.json([]);
        }

        const result = await pool.query(
            `SELECT *
             FROM ads
             WHERE category = $1
               AND id <> $2
             LIMIT 12`,
            [adResult.rows[0].category, adId]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get up to 12 other products from the same category.
router.get("/products/:id/similar", async (req, res) => {
    try {
        const { id: productId } = req.params;
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [productId]);

        if (productResult.rows.length === 0) {
            return res.json([]);
        }

        const result = await pool.query(
            `SELECT *
             FROM products
             WHERE category = $1
               AND id <> $2
             LIMIT 12`,
            [productResult.rows[0].category, productId]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get similar advertisements for a given ad
router.get("/recommendations/similar-ads/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 6;

        const adResult = await pool.query(
            "SELECT * FROM ads WHERE id = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)",
            [id]
        );
        if (adResult.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const currentAd = adResult.rows[0];
        const allAdsResult = await pool.query(
            "SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND id != $1",
            [id]
        );

        const similarAds = getSimilarAdsByScore(allAdsResult.rows, currentAd, limitValue);

        res.json(similarAds);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get similar products for a given product
router.get("/recommendations/similar-products/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 6;

        const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const currentProduct = productResult.rows[0];
        const allProductsResult = await pool.query("SELECT * FROM products WHERE id != $1", [id]);

        const similarProducts = getSimilarProductsByScore(allProductsResult.rows, currentProduct, limitValue);

        res.json(similarProducts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get related brands for a given product
router.get("/recommendations/related-brands/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 6;

        const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const currentProduct = productResult.rows[0];
        const allProductsResult = await pool.query("SELECT * FROM products");
        const allBrandsResult = await pool.query("SELECT * FROM brands ORDER BY name");

        const relatedBrands = getRelatedBrands(allBrandsResult.rows, allProductsResult.rows, currentProduct, limitValue);

        res.json(relatedBrands);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get trending advertisements and products
router.get("/recommendations/trending", async (req, res) => {
    try {
        const { limit, period = 'daily' } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 8;

        // AI-powered trending ads (Phase 14.3)
        const trendingAds = await recommendationService.getTrendingAds(limitValue, period);

        // Trending products (preserved from original)
        const trendingProductsResult = await pool.query(
            `SELECT p.*,
                    (SELECT COUNT(*) FROM product_views pv WHERE pv.product_id = p.id) AS view_count
             FROM products p
             ORDER BY view_count DESC, p.created_at DESC
             LIMIT $1`,
            [limitValue]
        );

        res.json({
            ads: trendingAds,
            products: trendingProductsResult.rows,
            period,
            engine: 'ai'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get recently viewed items for the authenticated user
router.get("/recommendations/recently-viewed", auth, async (req, res) => {
    try {
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 10;

        // Recently viewed ads
        const recentAdsResult = await pool.query(
            `SELECT a.*, r.created_at AS viewed_at
             FROM recently_viewed r
             JOIN ads a ON a.id = r.ad_id
             WHERE r.user_id = $1
             ORDER BY r.created_at DESC
             LIMIT $2`,
            [req.user.id, limitValue]
        );

        // Recently viewed products
        const recentProductsResult = await pool.query(
            `SELECT p.*, pv.created_at AS viewed_at
             FROM product_views pv
             JOIN products p ON p.id = pv.product_id
             WHERE pv.user_id = $1
             ORDER BY pv.created_at DESC
             LIMIT $2`,
            [req.user.id, limitValue]
        );

        res.json({
            ads: recentAdsResult.rows,
            products: recentProductsResult.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get personalized recommendations for the authenticated user
router.get("/recommendations/for-you", auth, async (req, res) => {
    try {
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 8;

        // Get user's recently viewed ads
        const recentAdsResult = await pool.query(
            `SELECT a.*
             FROM recently_viewed r
             JOIN ads a ON a.id = r.ad_id
             WHERE r.user_id = $1
             ORDER BY r.created_at DESC
             LIMIT 20`,
            [req.user.id]
        );

        // Get user's recently viewed products
        const recentProductsResult = await pool.query(
            `SELECT p.*
             FROM product_views pv
             JOIN products p ON p.id = pv.product_id
             WHERE pv.user_id = $1
             ORDER BY pv.created_at DESC
             LIMIT 20`,
            [req.user.id]
        );

        // Get user's favorite products
        const favoriteProductsResult = await pool.query(
            `SELECT p.*
             FROM product_favorites pf
             JOIN products p ON p.id = pf.product_id
             WHERE pf.user_id = $1
             ORDER BY pf.created_at DESC
             LIMIT 20`,
            [req.user.id]
        );

        // Get user's favorite ads
        const favoriteAdsResult = await pool.query(
            `SELECT a.*
             FROM favorites f
             JOIN ads a ON a.id = f.ad_id
             WHERE f.user_id = $1
             ORDER BY f.created_at DESC
             LIMIT 20`,
            [req.user.id]
        );

        // Combine all user-interacted items for collaborative filtering
        const userViewedAds = [...recentAdsResult.rows, ...favoriteAdsResult.rows];
        const userViewedProducts = [...recentProductsResult.rows, ...favoriteProductsResult.rows];

        // Get all active ads and products for recommendation
        const allAdsResult = await pool.query(
            "SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)"
        );
        const allProductsResult = await pool.query("SELECT * FROM products");

        // Generate personalized recommendations
        const recommendedAds = getPersonalizedRecommendations(allAdsResult.rows, userViewedAds, limitValue);
        const recommendedProducts = getPersonalizedRecommendations(allProductsResult.rows, userViewedProducts, limitValue);

        // If not enough personalized results, fall back to trending
        if (recommendedAds.length < limitValue) {
            const trendingAdsResult = await pool.query(
                `SELECT a.*,
                        (SELECT COUNT(*) FROM ad_views av WHERE av.ad_id = a.id) AS view_count
                 FROM ads a
                 WHERE a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
                 ORDER BY view_count DESC, a.favorites DESC, a.created_at DESC
                 LIMIT $1`,
                [limitValue - recommendedAds.length]
            );
            recommendedAds.push(...trendingAdsResult.rows);
        }

        if (recommendedProducts.length < limitValue) {
            const trendingProductsResult = await pool.query(
                `SELECT p.*,
                        (SELECT COUNT(*) FROM product_views pv WHERE pv.product_id = p.id) AS view_count
                 FROM products p
                 ORDER BY view_count DESC, p.created_at DESC
                 LIMIT $1`,
                [limitValue - recommendedProducts.length]
            );
            recommendedProducts.push(...trendingProductsResult.rows);
        }

        res.json({
            ads: recommendedAds.slice(0, limitValue),
            products: recommendedProducts.slice(0, limitValue)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Track an ad view for recommendations
router.post("/recommendations/track-ad-view/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const adResult = await pool.query("SELECT * FROM ads WHERE id = $1", [id]);
        if (adResult.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const userId = req.user?.id || null;
        await pool.query("INSERT INTO ad_views (ad_id, user_id) VALUES ($1, $2)", [id, userId]);

        res.json({ message: "Ad view tracked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Submit feedback on a recommendation
router.post("/recommendations/feedback", auth, async (req, res) => {
    try {
        const { target_type, target_id, action } = req.body;
        if (!target_type || !target_id || !action) {
            return res.status(400).json({ message: "target_type, target_id, and action are required" });
        }

        const validActions = ['click', 'dismiss', 'save'];
        if (!validActions.includes(action)) {
            return res.status(400).json({ message: `action must be one of: ${validActions.join(', ')}` });
        }

        const validTypes = ['product', 'ad', 'brand'];
        if (!validTypes.includes(target_type)) {
            return res.status(400).json({ message: `target_type must be one of: ${validTypes.join(', ')}` });
        }

        await pool.query(
            `INSERT INTO recommendation_feedback (user_id, target_type, target_id, action)
             VALUES ($1, $2, $3, $4)`,
            [req.user.id, target_type, target_id, action]
        );

        res.json({ message: "Feedback recorded" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get recommendation analytics for the authenticated user
router.get("/recommendations/analytics", auth, async (req, res) => {
    try {
        const feedbackResult = await pool.query(
            `SELECT action, COUNT(*) AS count
             FROM recommendation_feedback
             WHERE user_id = $1
             GROUP BY action`,
            [req.user.id]
        );

        const analytics = {
            clicks: 0,
            dismisses: 0,
            saves: 0
        };

        feedbackResult.rows.forEach((row) => {
            if (row.action === 'click') analytics.clicks = Number(row.count);
            if (row.action === 'dismiss') analytics.dismisses = Number(row.count);
            if (row.action === 'save') analytics.saves = Number(row.count);
        });

        res.json(analytics);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;