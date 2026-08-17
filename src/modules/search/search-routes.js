/**
 * Search & Discovery Routes
 *
 * Extracted from server.js (Phase 8.2 — Low-Risk Extraction).
 * Provides global search, suggestions, autocomplete, trending, saved searches,
 * AI search, discovery feed/search, recently-viewed, and search analytics.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const { ensureAdsMedia, ensureProductsMedia } = require('../../placeholder-media');
const {
    correctSearchQuery,
    normalizeSearchText,
    scoreSearchResult,
    buildSuggestions,
    scoreAdMatch
} = require('../../discovery-utils');

const router = Router();

function buildAdsSearchFilters(queryParams, pattern, startIndex = 1) {
    const { country, city, category, brand, platform, min_price, max_price } = queryParams;
    let where = "status = 'active' AND (is_archived IS NULL OR is_archived = false)";
    const values = [];
    let index = startIndex;

    if (pattern) {
        where += ` AND (title LIKE $${index} ESCAPE '\\' OR description LIKE $${index} ESCAPE '\\' OR product_name LIKE $${index} ESCAPE '\\' OR brand LIKE $${index} ESCAPE '\\')`;
        values.push(pattern);
        index += 1;
    }
    if (country) {
        where += ` AND country = $${index}`;
        values.push(country);
        index += 1;
    }
    if (city) {
        where += ` AND city = $${index}`;
        values.push(city);
        index += 1;
    }
    if (category) {
        where += ` AND category = $${index}`;
        values.push(category);
        index += 1;
    }
    if (brand) {
        where += ` AND brand = $${index}`;
        values.push(brand);
        index += 1;
    }
    if (platform) {
        where += ` AND platform = $${index}`;
        values.push(platform);
        index += 1;
    }
    if (min_price) {
        where += ` AND CAST(COALESCE(price, 0) AS REAL) >= $${index}`;
        values.push(Number(min_price));
        index += 1;
    }
    if (max_price) {
        where += ` AND CAST(COALESCE(price, 0) AS REAL) <= $${index}`;
        values.push(Number(max_price));
        index += 1;
    }

    return { where, values, index };
}

// ===== Enterprise Search Engine & AI Discovery API =====

// GET /api/search - Global search across all entities
router.get("/search", async (req, res) => {
    try {
        const q = (req.query.q || '').toString().trim().slice(0, 120);
        const { country, city, category, brand, platform, min_price, max_price, verified, limit = 20, offset = 0, page } = req.query;
        const limitValue = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 50);
        const pageValue = Math.max(parseInt(page, 10) || 1, 1);
        const offsetValue = req.query.offset != null
            ? Math.max(parseInt(offset, 10) || 0, 0)
            : (pageValue - 1) * limitValue;

        if (!q) {
            return res.json({ query: '', ads: [], products: [], brands: [], advertisers: [], categories: [], cities: [], total: 0, page: pageValue, limit: limitValue, hasMore: false });
        }

        const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
        const { where, values, index } = buildAdsSearchFilters(req.query, pattern);

        const [ads, adsCount, products, brands, advertisers, categories, cities] = await Promise.all([
            pool.query(`SELECT * FROM ads WHERE ${where} ORDER BY id DESC LIMIT $${index} OFFSET $${index + 1}`, [...values, limitValue, offsetValue]),
            pool.query(`SELECT COUNT(*)::int AS total FROM ads WHERE ${where}`, values),
            pool.query(`SELECT * FROM products WHERE name LIKE $1 ESCAPE '\\' OR description LIKE $1 ESCAPE '\\' LIMIT $2`, [pattern, limitValue]),
            pool.query(`SELECT * FROM brands WHERE name LIKE $1 ESCAPE '\\' LIMIT $2`, [pattern, limitValue]),
            pool.query(`SELECT * FROM advertisers WHERE company_name LIKE $1 ESCAPE '\\' LIMIT $2`, [pattern, limitValue]),
            pool.query(`SELECT * FROM categories WHERE name_ar LIKE $1 ESCAPE '\\' OR name_en LIKE $1 ESCAPE '\\' LIMIT $2`, [pattern, limitValue]),
            pool.query(`SELECT * FROM morocco_cities WHERE name_ar LIKE $1 ESCAPE '\\' OR name_en LIKE $1 ESCAPE '\\' LIMIT $2`, [pattern, limitValue])
        ]);

        const filteredAds = ads.rows;
        const adsTotal = Number(adsCount.rows[0]?.total || 0);

        // Log search
        await pool.query("INSERT INTO search_logs (query, user_id, results_count) VALUES ($1, $2, $3)", [q, req.user?.id || null, filteredAds.length + products.rows.length + brands.rows.length]);

        res.json({
            query: q,
            ads: ensureAdsMedia(filteredAds),
            products: ensureProductsMedia(products.rows),
            brands: brands.rows,
            advertisers: advertisers.rows,
            categories: categories.rows,
            cities: cities.rows,
            total: adsTotal + products.rows.length + brands.rows.length,
            adsTotal,
            page: pageValue,
            limit: limitValue,
            hasMore: offsetValue + filteredAds.length < adsTotal
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/search/suggestions - Live search suggestions
router.get("/search/suggestions", async (req, res) => {
    try {
        const q = (req.query.q || '').toString().trim().slice(0, 120);
        if (!q) return res.json([]);

        const [ads, products, brands, cities] = await Promise.all([
            pool.query("SELECT title, product_name, brand FROM ads WHERE status = 'active' AND (title LIKE $1 OR product_name LIKE $1 OR brand LIKE $1) LIMIT 5", [`%${q}%`]),
            pool.query("SELECT name FROM products WHERE name LIKE $1 LIMIT 5", [`%${q}%`]),
            pool.query("SELECT name FROM brands WHERE name LIKE $1 LIMIT 5", [`%${q}%`]),
            pool.query("SELECT name_ar, name_en FROM morocco_cities WHERE name_ar LIKE $1 OR name_en LIKE $1 LIMIT 5", [`%${q}%`])
        ]);

        const suggestions = [
            ...ads.rows.flatMap(a => [a.title, a.product_name, a.brand]).filter(Boolean),
            ...products.rows.map(p => p.name),
            ...brands.rows.map(b => b.name),
            ...cities.rows.flatMap(c => [c.name_ar, c.name_en])
        ].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, 10);

        res.json(suggestions);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/search/trending - Trending searches
router.get("/search/trending", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT keyword, searches_count FROM trending_searches WHERE TRIM(keyword) <> '' ORDER BY searches_count DESC LIMIT 10"
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/search/save - Save a search query
router.post("/search/save", auth, async (req, res) => {
    try {
        const { query, filters } = req.body;
        if (!query) return res.status(400).json({ message: "query is required" });
        const result = await pool.query(
            "INSERT INTO saved_searches (user_id, query, filters) VALUES ($1, $2, $3) RETURNING *",
            [req.user.id, query, filters ? JSON.stringify(filters) : null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/search/saved - Get user's saved searches
router.get("/search/saved", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM saved_searches WHERE user_id = $1 ORDER BY created_at DESC",
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/discovery/feed - AI discovery feed
router.get("/discovery/feed", auth, async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
        const userId = req.user.id;

        // Get user's interests from viewed/favorited ads
        const interests = await pool.query(
            `SELECT DISTINCT category, brand FROM ads 
             WHERE id IN (SELECT ad_id FROM ad_views WHERE user_id = $1)
             OR id IN (SELECT ad_id FROM favorites WHERE user_id = $1)
             LIMIT 10`,
            [userId]
        );

        let feedQuery = `SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)`;
        const params = [];
        let paramCount = 0;

        if (interests.rows.length > 0) {
            const categories = interests.rows.map(r => r.category).filter(Boolean);
            const brands = interests.rows.map(r => r.brand).filter(Boolean);
            if (categories.length > 0 || brands.length > 0) {
                feedQuery += ` AND (`;
                const conditions = [];
                if (categories.length > 0) {
                    paramCount++;
                    conditions.push(`category IN (${categories.map((_, i) => `$${paramCount + i}`).join(',')})`);
                    params.push(...categories);
                    paramCount += categories.length - 1;
                }
                if (brands.length > 0) {
                    paramCount++;
                    conditions.push(`brand IN (${brands.map((_, i) => `$${paramCount + i}`).join(',')})`);
                    params.push(...brands);
                    paramCount += brands.length - 1;
                }
                feedQuery += conditions.join(' OR ') + `)`;
            }
        }

        feedQuery += ` ORDER BY views DESC, favorites DESC LIMIT $${paramCount + 1}`;
        params.push(limit);

        const result = await pool.query(feedQuery, params);
        res.json({ feed: ensureAdsMedia(result.rows), basedOn: interests.rows.length > 0 ? 'interests' : 'trending' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/search/analytics - Search analytics
router.get("/search/analytics", auth, requireRole("admin"), async (req, res) => {
    try {
        const [totalSearches, topQueries, clicks, conversions] = await Promise.all([
            pool.query("SELECT COUNT(*) as count FROM search_logs"),
            pool.query("SELECT query, COUNT(*) as count FROM search_logs GROUP BY query ORDER BY count DESC LIMIT 20"),
            pool.query("SELECT COUNT(*) as count FROM analytics_events WHERE event_type = 'search_click'"),
            pool.query("SELECT COUNT(*) as count FROM analytics_events WHERE event_type = 'search_conversion'")
        ]);
        res.json({
            total_searches: totalSearches.rows[0].count,
            top_queries: topQueries.rows,
            clicks: clicks.rows[0].count,
            conversions: conversions.rows[0].count
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== AI Search & Discovery =====

// GET /api/ai-search - Unified AI-assisted search
router.get("/ai-search", async (req, res) => {
    try {
        const query = (req.query.q || '').toString().trim().slice(0, 120);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 20);

        if (!query) {
            return res.json({ success: true, query: '', correctedQuery: '', correctionApplied: false, ads: [], products: [], brands: [], results: [] });
        }

        const [adsResult, productsResult, brandsResult, titleVocab] = await Promise.all([
            pool.query(`SELECT id, title, product_name, brand, description, category, views, favorites, image_url, status FROM ads
                WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)
                  AND (LOWER(title) LIKE LOWER($1) OR LOWER(description) LIKE LOWER($1) OR LOWER(product_name) LIKE LOWER($1) OR LOWER(brand) LIKE LOWER($1) OR LOWER(category) LIKE LOWER($1))
                ORDER BY views DESC, favorites DESC LIMIT $2`, [`%${query}%`, Math.max(limit * 10, 50)]),
            pool.query(`SELECT p.id, p.name, p.description, p.category, p.image_url, b.name AS brand_name FROM products p
                LEFT JOIN brands b ON b.id = p.brand_id
                WHERE LOWER(p.name) LIKE LOWER($1) OR LOWER(p.description) LIKE LOWER($1) OR LOWER(p.category) LIKE LOWER($1)
                LIMIT $2`, [`%${query}%`, Math.max(limit * 10, 50)]),
            pool.query(`SELECT id, name, description, country, logo_url FROM brands
                WHERE LOWER(name) LIKE LOWER($1) OR LOWER(description) LIKE LOWER($1)
                LIMIT $2`, [`%${query}%`, Math.max(limit * 5, 25)]),
            pool.query(`SELECT DISTINCT title FROM ads WHERE status = 'active' AND title IS NOT NULL LIMIT 200`)
        ]);

        const vocabulary = [
            ...titleVocab.rows.map((row) => row.title),
            ...adsResult.rows.flatMap((ad) => [ad.title, ad.product_name, ad.brand, ad.category]),
            ...productsResult.rows.flatMap((product) => [product.name, product.description, product.category, product.brand_name]),
            ...brandsResult.rows.map((brand) => brand.name)
        ];

        let correctedQuery = null;
        try {
            correctedQuery = correctSearchQuery(query, vocabulary);
        } catch (e) {
            correctedQuery = null;
        }
        const searchQuery = correctedQuery || query;
        const normalizedQuery = normalizeSearchText(searchQuery);

        const includesQuery = (values) => values.some((value) => {
            try { return normalizeSearchText(value).includes(normalizedQuery); }
            catch (e) { return false; }
        });

        const ranked = (items, fields, popularityField) => items
            .filter((item) => includesQuery(fields.map((field) => item[field])))
            .map((item) => {
                let score = 0;
                try { score = scoreSearchResult(item, searchQuery, fields, item[popularityField]); }
                catch (e) { score = 0; }
                return { item, score };
            })
            .sort((left, right) => right.score - left.score)
            .slice(0, limit)
            .map((entry) => entry.item);

        const ads = ranked(adsResult.rows, ['title', 'product_name', 'brand', 'description', 'category'], 'views');
        const products = ranked(productsResult.rows, ['name', 'brand_name', 'description', 'category'], 'id');
        const brands = ranked(brandsResult.rows, ['name', 'description', 'country'], 'id');

        try {
            await pool.query("INSERT INTO search_logs (query, user_id, results_count) VALUES ($1, $2, $3)", [searchQuery, null, ads.length + products.length + brands.length]);
        } catch (e) { /* ignore */ }

        try {
            await pool.query(`INSERT INTO trending_searches (keyword, searches_count)
                VALUES ($1, 1)
                ON CONFLICT(keyword) DO UPDATE SET searches_count = searches_count + 1`, [searchQuery]);
        } catch (e) { /* ignore */ }

        res.json({
            success: true,
            query,
            correctedQuery: searchQuery,
            correctionApplied: normalizeSearchText(query) !== normalizedQuery,
            ads: ensureAdsMedia(ads),
            products: ensureProductsMedia(products),
            brands,
            results: {
                ads: ensureAdsMedia(ads),
                products: ensureProductsMedia(products),
                brands
            }
        });
    } catch (err) {
        console.error("AI Search error:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

// GET /api/ai-search/suggestions - AI search suggestions
router.get("/ai-search/suggestions", async (req, res) => {
    try {
        const query = (req.query.q || '').toString().trim().slice(0, 120);
        if (!query) return res.json([]);
        const [adsResult, productsResult, brandsResult] = await Promise.all([
            pool.query("SELECT title, product_name, brand FROM ads WHERE status = 'active'"),
            pool.query("SELECT name FROM products"),
            pool.query("SELECT name FROM brands")
        ]);
        const needle = normalizeSearchText(query);
        const suggestions = [...new Set([
            ...adsResult.rows.flatMap((ad) => [ad.title, ad.product_name, ad.brand]),
            ...productsResult.rows.map((product) => product.name),
            ...brandsResult.rows.map((brand) => brand.name)
        ].filter(Boolean).filter((value) => normalizeSearchText(value).includes(needle)))].slice(0, 8);
        res.json(suggestions);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/ai-search/trending - AI trending searches
router.get("/ai-search/trending", async (req, res) => {
    try {
        const result = await pool.query(`SELECT keyword AS query, searches_count AS count
            FROM trending_searches
            WHERE TRIM(keyword) <> ''
            ORDER BY searches_count DESC, id DESC
            LIMIT 8`);
        if (result.rows.length === 0) {
            return res.json([
                { query: "هاتف ذكي", count: 1250 },
                { query: "سيارة", count: 980 },
                { query: "شقة للبيع", count: 850 },
                { query: "لابتوب", count: 720 },
                { query: "أحذية رياضية", count: 640 },
                { query: "ساعة", count: 510 },
                { query: "كاميرا", count: 430 },
                { query: "دراجة", count: 350 }
            ]);
        }
        res.json(result.rows);
    } catch (err) {
        res.json([
            { query: "هاتف ذكي", count: 1250 },
            { query: "سيارة", count: 980 },
            { query: "شقة للبيع", count: 850 },
            { query: "لابتوب", count: 720 },
            { query: "أحذية رياضية", count: 640 }
        ]);
    }
});

// ===== Discovery API =====

// POST /api/discovery/search - Discovery search
router.post("/discovery/search", auth, async (req, res) => {
    try {
        const { query, country, city, category, brand, platform, date } = req.body || {};
        const normalizedQuery = (query || '').toString().trim().slice(0, 120);
        const resultLimit = 100;

        const pattern = normalizedQuery ? `%${normalizedQuery.replace(/[\\%_]/g, "\\$&")}%` : null;
        const filterParams = { country, city, category, brand, platform };
        const { where, values, index } = buildAdsSearchFilters(filterParams, pattern);

        let dateWhere = where;
        const dateValues = [...values];
        let dateIndex = index;
        if (date) {
            dateWhere += ` AND created_at >= $${dateIndex} AND created_at < $${dateIndex + 1}`;
            dateValues.push(date, `${date}T23:59:59.999Z`);
            dateIndex += 2;
        }

        const [result, suggestionSample] = await Promise.all([
            pool.query(`SELECT * FROM ads WHERE ${dateWhere} ORDER BY views DESC, id DESC LIMIT $${dateIndex}`, [...dateValues, resultLimit]),
            normalizedQuery
                ? pool.query(`SELECT title, brand, category FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) AND title LIKE $1 ESCAPE '\\' LIMIT 50`, [`%${normalizedQuery.slice(0, 3).replace(/[\\%_]/g, "\\$&")}%`])
                : Promise.resolve({ rows: [] })
        ]);

        const scored = result.rows
            .map((ad) => ({ ad, score: scoreAdMatch(ad, normalizedQuery) }))
            .sort((left, right) => right.score - left.score || Number(right.ad.views || 0) - Number(left.ad.views || 0));

        await pool.query("INSERT INTO search_logs (query, user_id, results_count) VALUES ($1, $2, $3)", [normalizedQuery, req.user?.id || null, scored.length]);

        res.json({
            results: ensureAdsMedia(scored.map((entry) => entry.ad)),
            suggestions: buildSuggestions(suggestionSample.rows, normalizedQuery),
            analytics: {
                totalResults: scored.length,
                query: normalizedQuery
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/discovery/recently-viewed - Track recently viewed
router.post("/discovery/recently-viewed", auth, async (req, res) => {
    try {
        const { adId } = req.body;
        if (!adId) return res.status(400).json({ message: "Missing ad id" });
        await pool.query("INSERT INTO recently_viewed (user_id, ad_id) VALUES ($1, $2)", [req.user.id, adId]);
        res.json({ message: "Tracked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/discovery/recently-viewed - Get recently viewed
router.get("/discovery/recently-viewed", auth, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT a.*
            FROM recently_viewed r
            JOIN ads a ON a.id = r.ad_id
            WHERE r.user_id = $1
            ORDER BY r.created_at DESC
            LIMIT 8
        `, [req.user.id]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/discovery/analytics - Discovery analytics
router.get("/discovery/analytics", auth, async (req, res) => {
    try {
        const result = await pool.query("SELECT query, results_count FROM search_logs ORDER BY id DESC LIMIT 10");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;