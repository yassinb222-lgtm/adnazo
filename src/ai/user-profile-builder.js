/**
 * AI User Profile Builder (Phase 14.3)
 *
 * Generates user preference profiles from search history, click history,
 * favorites, purchases, categories, countries, and languages.
 */
const pool = require('../../db');
const { db } = require('../../db');
const recommendationCache = require('./recommendation-cache');

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ai_user_profiles (
            user_id INTEGER PRIMARY KEY,
            profile_data TEXT NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

ensureSchema();

function emptyProfile(userId) {
    return {
        userId,
        searchHistory: [],
        clickHistory: [],
        favorites: [],
        purchases: [],
        categories: {},
        countries: {},
        languages: {},
        topCategories: [],
        topCountries: [],
        topLanguages: [],
        eventCount: 0,
        updatedAt: new Date().toISOString()
    };
}

function incrementMap(map, key, weight = 1) {
    if (!key) return;
    const normalized = String(key).toLowerCase().trim();
    if (!normalized) return;
    map[normalized] = (map[normalized] || 0) + weight;
}

function topEntries(map, limit = 5) {
    return Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([value, score]) => ({ value, score }));
}

async function fetchSearchHistory(userId) {
    const result = await pool.query(
        `SELECT query, results_count, created_at FROM search_analytics
         WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [userId]
    );
    const logs = await pool.query(
        `SELECT query, results_count, created_at FROM search_logs
         WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
        [userId]
    );
    return [...result.rows, ...logs.rows].slice(0, 50);
}

async function fetchClickHistory(userId) {
    const clicks = await pool.query(
        `SELECT ac.ad_id, ac.created_at, a.category, a.country, a.language
         FROM ad_clicks ac
         LEFT JOIN ads a ON a.id = ac.ad_id
         WHERE ac.user_id = $1 ORDER BY ac.created_at DESC LIMIT 50`,
        [userId]
    );
    const views = await pool.query(
        `SELECT av.ad_id, av.created_at, a.category, a.country, a.language
         FROM ad_views av
         LEFT JOIN ads a ON a.id = av.ad_id
         WHERE av.user_id = $1 ORDER BY av.created_at DESC LIMIT 50`,
        [userId]
    );
    return [...clicks.rows, ...views.rows].slice(0, 50);
}

async function fetchFavorites(userId) {
    const result = await pool.query(
        `SELECT f.ad_id, f.created_at, a.category, a.country, a.language, a.title
         FROM favorites f
         LEFT JOIN ads a ON a.id = f.ad_id
         WHERE f.user_id = $1 ORDER BY f.created_at DESC LIMIT 30`,
        [userId]
    );
    return result.rows;
}

async function fetchPurchases(userId) {
    try {
        const result = await pool.query(
            `SELECT o.id AS order_id, o.total_amount, o.created_at,
                    oi.product_id, oi.quantity, oi.price
             FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             WHERE o.user_id = $1 AND o.status = 'completed'
             ORDER BY o.created_at DESC LIMIT 30`,
            [userId]
        );
        return result.rows;
    } catch (_) {
        return [];
    }
}

async function fetchRecommendationEvents(userId) {
    try {
        const result = await pool.query(
            `SELECT event_type, item_type, item_id, category, country, language, created_at
             FROM ai_recommendation_events
             WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
            [userId]
        );
        return result.rows;
    } catch (_) {
        return [];
    }
}

function buildProfileFromData(userId, data) {
    const profile = emptyProfile(userId);
    const { searchHistory, clickHistory, favorites, purchases, events } = data;

    profile.searchHistory = searchHistory.map((r) => ({
        query: r.query,
        resultsCount: r.results_count,
        at: r.created_at
    }));

    profile.clickHistory = clickHistory.map((r) => ({
        adId: r.ad_id,
        category: r.category,
        country: r.country,
        at: r.created_at
    }));

    profile.favorites = favorites.map((r) => ({
        adId: r.ad_id,
        title: r.title,
        category: r.category,
        at: r.created_at
    }));

    profile.purchases = purchases.map((r) => ({
        orderId: r.order_id,
        productId: r.product_id,
        amount: r.total_amount,
        at: r.created_at
    }));

    for (const row of searchHistory) {
        if (row.query) incrementMap(profile.categories, extractCategoryFromQuery(row.query), 1);
    }

    for (const row of clickHistory) {
        incrementMap(profile.categories, row.category, 2);
        incrementMap(profile.countries, row.country, 1);
        incrementMap(profile.languages, row.language, 1);
    }

    for (const row of favorites) {
        incrementMap(profile.categories, row.category, 3);
        incrementMap(profile.countries, row.country, 2);
        incrementMap(profile.languages, row.language, 1);
    }

    for (const evt of events) {
        incrementMap(profile.categories, evt.category, 1);
        incrementMap(profile.countries, evt.country, 1);
        incrementMap(profile.languages, evt.language, 1);
    }

    profile.topCategories = topEntries(profile.categories);
    profile.topCountries = topEntries(profile.countries);
    profile.topLanguages = topEntries(profile.languages);
    profile.eventCount = events.length + clickHistory.length + favorites.length;
    profile.updatedAt = new Date().toISOString();

    return profile;
}

function extractCategoryFromQuery(query) {
    const terms = (query || '').toLowerCase().split(/\s+/);
    const categoryKeywords = ['electronics', 'fashion', 'food', 'services', 'vehicles', 'real estate', 'jobs'];
    for (const kw of categoryKeywords) {
        if (terms.some((t) => kw.includes(t) || t.includes(kw.split(' ')[0]))) {
            return kw;
        }
    }
    return null;
}

async function buildProfile(userId) {
    if (!userId) return emptyProfile(null);

    const [searchHistory, clickHistory, favorites, purchases, events] = await Promise.all([
        fetchSearchHistory(userId),
        fetchClickHistory(userId),
        fetchFavorites(userId),
        fetchPurchases(userId),
        fetchRecommendationEvents(userId)
    ]);

    return buildProfileFromData(userId, {
        searchHistory, clickHistory, favorites, purchases, events
    });
}

async function getProfile(userId, useCache = true) {
    if (!userId) return emptyProfile(null);

    const cacheKey = recommendationCache.buildKey('profile', userId);

    if (useCache) {
        const cached = await recommendationCache.get(cacheKey);
        if (cached) return cached;
    }

    const profile = await buildProfile(userId);

    try {
        db.prepare(`
            INSERT INTO ai_user_profiles (user_id, profile_data, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(user_id) DO UPDATE SET
                profile_data = excluded.profile_data,
                updated_at = CURRENT_TIMESTAMP
        `).run(userId, JSON.stringify(profile));
    } catch (_) {
        // Non-fatal persistence failure
    }

    await recommendationCache.set(cacheKey, profile, recommendationCache.getTtl('profile'));
    return profile;
}

async function invalidateProfile(userId) {
    try {
        db.prepare('DELETE FROM ai_user_profiles WHERE user_id = ?').run(userId);
    } catch (_) {}
    await recommendationCache.invalidateUser(userId);
}

function scoreAdForProfile(ad, profile) {
    if (!profile || !ad) return 0;
    let score = 0;

    for (const { value, score: weight } of profile.topCategories) {
        if (ad.category && ad.category.toLowerCase() === value) {
            score += weight * 3;
        }
    }
    for (const { value, score: weight } of profile.topCountries) {
        if (ad.country && ad.country.toLowerCase() === value) {
            score += weight * 2;
        }
    }
    for (const { value, score: weight } of profile.topLanguages) {
        if (ad.language && ad.language.toLowerCase() === value) {
            score += weight * 1;
        }
    }
    for (const fav of profile.favorites) {
        if (fav.category && ad.category && fav.category.toLowerCase() === ad.category.toLowerCase()) {
            score += 2;
        }
    }
    return score;
}

module.exports = {
    ensureSchema,
    emptyProfile,
    buildProfile,
    buildProfileFromData,
    getProfile,
    invalidateProfile,
    scoreAdForProfile,
    incrementMap,
    topEntries,
    fetchSearchHistory,
    fetchClickHistory,
    fetchFavorites,
    fetchPurchases
};
