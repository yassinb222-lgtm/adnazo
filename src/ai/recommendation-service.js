/**
 * AI Recommendation Service (Phase 14.3)
 *
 * Orchestrates personalized, trending, similar, popular, and new ad
 * recommendations with caching and user profile integration.
 */
const pool = require('../../db');
const recommendationCache = require('./recommendation-cache');
const userProfileBuilder = require('./user-profile-builder');
const trendingEngine = require('./trending-engine');
const similarAdsEngine = require('./similar-ads-engine');
const eventCollector = require('./event-collector');
const { ensureAdsMedia } = require('../placeholder-media');

function clampLimit(limit, defaultVal = 8, max = 50) {
    const parsed = parseInt(limit, 10);
    if (Number.isNaN(parsed)) return defaultVal;
    return Math.min(Math.max(parsed, 1), max);
}

async function getPersonalizedAds(userId, limit = 8) {
    const limitValue = clampLimit(limit);
    const cacheKey = recommendationCache.buildKey('personalized', userId, limitValue);

    return recommendationCache.getOrSet(cacheKey, async () => {
        const profile = await userProfileBuilder.getProfile(userId);
        const allAds = await pool.query(
            `SELECT * FROM ads WHERE status = 'active'
             AND (is_archived IS NULL OR is_archived = false)`
        );

        const viewedIds = new Set([
            ...profile.clickHistory.map((c) => c.adId),
            ...profile.favorites.map((f) => f.adId)
        ]);

        const scored = allAds.rows
            .filter((ad) => !viewedIds.has(ad.id))
            .map((ad) => ({
                ad,
                score: userProfileBuilder.scoreAdForProfile(ad, profile)
            }))
            .filter((e) => e.score > 0)
            .sort((a, b) => b.score - a.score);

        let results = scored.slice(0, limitValue).map((e) => ({
            ...e.ad,
            recommendationScore: e.score,
            recommendationType: 'personalized'
        }));

        if (results.length < limitValue) {
            const trending = await trendingEngine.getTrendingAdsFull(
                trendingEngine.PERIODS.DAILY,
                limitValue - results.length
            );
            const existingIds = new Set(results.map((r) => r.id));
            for (const ad of trending) {
                if (!existingIds.has(ad.id) && !viewedIds.has(ad.id)) {
                    results.push({ ...ad, recommendationType: 'trending_fallback' });
                }
            }
        }

        return ensureAdsMedia(results.slice(0, limitValue));
    }, recommendationCache.getTtl('personalized'));
}

async function getTrendingAds(limit = 8, period = 'daily') {
    const limitValue = clampLimit(limit);
    const cacheKey = recommendationCache.buildKey('trending', period, limitValue);

    return recommendationCache.getOrSet(cacheKey, async () => {
        const ads = await trendingEngine.getTrendingAdsFull(period, limitValue);
        return ensureAdsMedia(ads.map((ad) => ({
            ...ad,
            recommendationType: 'trending',
            period
        })));
    }, recommendationCache.getTtl('trending'));
}

async function getSimilarAds(adId, limit = 6) {
    const limitValue = clampLimit(limit, 6, 20);
    const cacheKey = recommendationCache.buildKey('similar', adId, limitValue);

    return recommendationCache.getOrSet(cacheKey, async () => {
        const { ad, similar } = await similarAdsEngine.getSimilarAds(adId, limitValue);
        if (!ad) return null;
        return {
            sourceAd: ad,
            similar: ensureAdsMedia(similar.map((s) => ({
                ...s,
                recommendationType: 'similar'
            })))
        };
    }, recommendationCache.getTtl('similar'));
}

async function getPopularAds(limit = 8) {
    const limitValue = clampLimit(limit);
    const cacheKey = recommendationCache.buildKey('popular', limitValue);

    return recommendationCache.getOrSet(cacheKey, async () => {
        const result = await pool.query(
            `SELECT a.*,
                    (COALESCE(a.views, 0) * 1 +
                     COALESCE(a.clicks, 0) * 3 +
                     COALESCE(a.favorites, 0) * 5 +
                     COALESCE(a.shares, 0) * 4) AS popularity_score
             FROM ads a
             WHERE a.status = 'active'
               AND (a.is_archived IS NULL OR a.is_archived = false)
             ORDER BY popularity_score DESC, a.created_at DESC
             LIMIT $1`,
            [limitValue]
        );
        return ensureAdsMedia(result.rows.map((ad) => ({
            ...ad,
            recommendationType: 'popular'
        })));
    }, recommendationCache.getTtl('popular'));
}

async function getNewAds(limit = 8) {
    const limitValue = clampLimit(limit);
    const cacheKey = recommendationCache.buildKey('new', limitValue);

    return recommendationCache.getOrSet(cacheKey, async () => {
        const result = await pool.query(
            `SELECT * FROM ads
             WHERE status = 'active'
               AND (is_archived IS NULL OR is_archived = false)
             ORDER BY created_at DESC
             LIMIT $1`,
            [limitValue]
        );
        return ensureAdsMedia(result.rows.map((ad) => ({
            ...ad,
            recommendationType: 'new'
        })));
    }, recommendationCache.getTtl('new'));
}

async function trackRecommendationView(userId, adId, context = {}) {
    eventCollector.trackAdView(adId, userId, {
        ...context,
        source: 'recommendation'
    });
}

async function trackRecommendationClick(userId, adId, context = {}) {
    eventCollector.trackAdClick(adId, userId, {
        ...context,
        source: 'recommendation'
    });
    if (userId) {
        await userProfileBuilder.invalidateProfile(userId);
    }
}

async function invalidateCaches(options = {}) {
    if (options.userId) {
        await recommendationCache.invalidateUser(options.userId);
    }
    if (options.adId) {
        await recommendationCache.invalidateAd(options.adId);
    }
    if (options.trending) {
        await recommendationCache.invalidateTrending();
    }
    if (options.all) {
        await recommendationCache.invalidateAll();
    }
}

// ===== Phase 15.3 — Enhanced Recommendations (backward compatible) =====

async function getHybridRecommendations(userId, options = {}) {
    const limit = clampLimit(options.limit || 8);
    const [personalized, trending, popular] = await Promise.all([
        getPersonalizedAds(userId, limit),
        getTrendingAds(Math.ceil(limit / 2), 'daily'),
        getPopularAds(Math.ceil(limit / 2))
    ]);
    const seen = new Set();
    const merged = [];
    for (const batch of [personalized, trending, popular]) {
        for (const ad of batch) {
            if (!seen.has(ad.id)) { seen.add(ad.id); merged.push({ ...ad, recommendationType: 'hybrid' }); }
            if (merged.length >= limit) break;
        }
        if (merged.length >= limit) break;
    }
    return merged.slice(0, limit);
}

async function getSearchAwareRecommendations(userId, query, limit = 8) {
    const limitValue = clampLimit(limit);
    if (!query) return getPersonalizedAds(userId, limitValue);
    const searchEngine = require('../search/search-engine');
    const rankingEngine = require('../search/ranking-engine');
    const { results } = searchEngine.searchAds(query, { userId, limit: limitValue * 2 });
    const ranked = rankingEngine.rankResults(results.map(r => ({ ad: r, searchScore: r.searchScore })));
    return ranked.slice(0, limitValue).map(ad => ({ ...ad, recommendationType: 'search_aware' }));
}

async function getSessionRecommendations(sessionId, limit = 8) {
    const limitValue = clampLimit(limit);
    const { db } = require('../../db');
    try {
        const recent = db.prepare(`
            SELECT query FROM recent_searches WHERE session_id = ? ORDER BY created_at DESC LIMIT 5
        `).all(sessionId);
        if (!recent.length) return getTrendingAds(limitValue);
        const queries = recent.map(r => r.query).join(' ');
        const searchEngine = require('../search/search-engine');
        const { results } = searchEngine.searchAds(queries, { sessionId, limit: limitValue });
        return results.map(ad => ({ ...ad, recommendationType: 'session' }));
    } catch (_) {
        return getTrendingAds(limitValue);
    }
}

async function getSimilarBuyers(userId, limit = 5) {
    const limitValue = clampLimit(limit, 5, 20);
    const profile = await userProfileBuilder.getProfile(userId);
    const categories = profile.preferredCategories || [];
    if (!categories.length) return [];
    const result = await pool.query(
        `SELECT DISTINCT advertiser_id FROM ads WHERE category IN (${categories.map(() => '?').join(',')}) LIMIT ?`,
        [...categories, limitValue]
    );
    return result.rows.map(r => ({ user_id: r.advertiser_id, similarity: 'category_overlap' }));
}

async function getSimilarSellers(userId, limit = 5) {
    const limitValue = clampLimit(limit, 5, 20);
    const userAds = await pool.query(
        `SELECT category FROM ads WHERE advertiser_id = ? AND status = 'active' LIMIT 10`, [userId]
    );
    const cats = [...new Set(userAds.rows.map(a => a.category).filter(Boolean))];
    if (!cats.length) return [];
    const result = await pool.query(
        `SELECT advertiser_id, COUNT(*) AS cnt FROM ads
         WHERE category IN (${cats.map(() => '?').join(',')}) AND advertiser_id != ?
         GROUP BY advertiser_id ORDER BY cnt DESC LIMIT ?`,
        [...cats, userId, limitValue]
    );
    return result.rows.map(r => ({ seller_id: r.advertiser_id, overlap_count: r.cnt }));
}

async function getCrossCategoryRecommendations(userId, limit = 8) {
    const limitValue = clampLimit(limit);
    const profile = await userProfileBuilder.getProfile(userId);
    const preferred = new Set(profile.preferredCategories || []);
    const allAds = await pool.query(
        `SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) LIMIT 200`
    );
    const cross = allAds.rows
        .filter(ad => ad.category && !preferred.has(ad.category))
        .sort((a, b) => (b.views || 0) - (a.views || 0))
        .slice(0, limitValue);
    return ensureAdsMedia(cross.map(ad => ({ ...ad, recommendationType: 'cross_category' })));
}

module.exports = {
    clampLimit,
    getPersonalizedAds,
    getTrendingAds,
    getSimilarAds,
    getPopularAds,
    getNewAds,
    trackRecommendationView,
    trackRecommendationClick,
    invalidateCaches,
    getHybridRecommendations,
    getSearchAwareRecommendations,
    getSessionRecommendations,
    getSimilarBuyers,
    getSimilarSellers,
    getCrossCategoryRecommendations
};
