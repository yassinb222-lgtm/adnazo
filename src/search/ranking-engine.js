/**
 * Ranking Engine (Phase 15.3)
 * Configurable multi-factor ranking for search results.
 */
const { db } = require('../../db');
const featuredEngine = require('../marketplace/featured-engine');

const DEFAULT_WEIGHTS = {
    relevance: 0.30,
    ctr: 0.10,
    conversion: 0.10,
    sellerReputation: 0.15,
    storeScore: 0.10,
    freshness: 0.10,
    featured: 0.10,
    distance: 0.05
};

function daysSince(dateStr) {
    if (!dateStr) return 365;
    return (Date.now() - new Date(dateStr).getTime()) / 86400000;
}

function getSellerReputation(advertiserId) {
    try {
        const row = db.prepare(`
            SELECT trust_score, seller_score FROM user_reputation
            WHERE user_id = ? AND deleted_at IS NULL LIMIT 1
        `).get(advertiserId);
        return row ? (row.trust_score + row.seller_score) / 2 : 50;
    } catch (_) {
        return 50;
    }
}

function getStoreScore(storeId) {
    if (!storeId) return 0;
    const store = db.prepare(`
        SELECT view_count, is_verified FROM stores WHERE id = ? AND deleted_at IS NULL
    `).get(storeId);
    if (!store) return 0;
    return Math.min(100, (store.view_count || 0) / 10 + (store.is_verified ? 20 : 0));
}

function getFeaturedBoost(adId) {
    const featured = featuredEngine.getActiveFeatured();
    let boost = 0;
    for (const f of featured) {
        if (f.ad_id === adId) boost += f.boost_score || 1;
    }
    return Math.min(boost * 10, 100);
}

function normalize(value, max = 100) {
    return Math.max(0, Math.min(100, value)) / max;
}

function rankResults(results, context = {}, weights = DEFAULT_WEIGHTS) {
    const w = { ...DEFAULT_WEIGHTS, ...weights };
    const userLat = context.latitude;
    const userLng = context.longitude;

    return results.map(item => {
        const ad = item.ad || item;
        const relevance = normalize(item.searchScore || item.score || 50);
        const views = ad.views || 1;
        const clicks = ad.clicks || 0;
        const ctr = normalize((clicks / views) * 100, 50);
        const conversion = normalize((ad.leads || 0) / Math.max(clicks, 1) * 100, 30);
        const sellerRep = normalize(getSellerReputation(ad.advertiser_id));
        const storeScore = normalize(getStoreScore(ad.store_id));
        const freshness = normalize(Math.max(0, 100 - daysSince(ad.created_at)), 100);
        const featured = normalize(getFeaturedBoost(ad.id));
        let distance = 50;
        if (userLat != null && userLng != null && ad.latitude != null && ad.longitude != null) {
            const d = haversineKm(userLat, userLng, ad.latitude, ad.longitude);
            distance = normalize(Math.max(0, 100 - d * 2), 100);
        }

        const finalScore =
            relevance * w.relevance +
            ctr * w.ctr +
            conversion * w.conversion +
            sellerRep * w.sellerReputation +
            storeScore * w.storeScore +
            freshness * w.freshness +
            featured * w.featured +
            distance * w.distance;

        return {
            ...ad,
            rankingScore: Math.round(finalScore * 1000) / 1000,
            rankingFactors: { relevance, ctr, conversion, sellerRep, storeScore, freshness, featured, distance }
        };
    }).sort((a, b) => b.rankingScore - a.rankingScore);
}

function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

module.exports = {
    DEFAULT_WEIGHTS,
    rankResults,
    haversineKm,
    getSellerReputation,
    getStoreScore,
    getFeaturedBoost
};
