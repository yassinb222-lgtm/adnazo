/**
 * Marketplace Intelligence (Phase 15.3)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../search/discovery-platform-schema');
const searchAnalytics = require('../search/search-analytics');

ensureSchema();

function getTrendingCategories(limit = 10) {
    return db.prepare(`
        SELECT category, COUNT(*) AS ad_count,
               SUM(COALESCE(views, 0)) AS total_views
        FROM ads WHERE (status = 'active' OR status IS NULL) AND category IS NOT NULL
        GROUP BY category ORDER BY total_views DESC, ad_count DESC LIMIT ?
    `).all(limit);
}

function getTrendingProducts(limit = 10) {
    return db.prepare(`
        SELECT title, category, COALESCE(views, 0) AS views, COALESCE(clicks, 0) AS clicks
        FROM ads WHERE (status = 'active' OR status IS NULL)
        ORDER BY views DESC, clicks DESC LIMIT ?
    `).all(limit);
}

function getMarketDemandScore(category = null) {
    const rows = category
        ? db.prepare(`
            SELECT COUNT(*) AS cnt, AVG(COALESCE(views, 0)) AS avg_views,
                   AVG(COALESCE(clicks, 0)) AS avg_clicks
            FROM ads WHERE (status = 'active' OR status IS NULL) AND category = ?
        `).get(category)
        : db.prepare(`
            SELECT COUNT(*) AS cnt, AVG(COALESCE(views, 0)) AS avg_views,
                   AVG(COALESCE(clicks, 0)) AS avg_clicks
            FROM ads WHERE (status = 'active' OR status IS NULL)
        `).get();

    const demand = (rows.cnt || 0) * 0.3 + (rows.avg_views || 0) * 0.4 + (rows.avg_clicks || 0) * 0.3;
    return Math.round(Math.min(100, demand) * 100) / 100;
}

function getPriceTrends(category = null, days = 30) {
    let query = `
        SELECT category,
               AVG(COALESCE(price, 0)) AS avg_price,
               MIN(COALESCE(price, 0)) AS min_price,
               MAX(COALESCE(price, 0)) AS max_price,
               COUNT(*) AS sample_size
        FROM ads WHERE (status = 'active' OR status IS NULL) AND price IS NOT NULL
    `;
    const params = [];
    if (category) { query += ' AND category = ?'; params.push(category); }
    query += ' GROUP BY category ORDER BY sample_size DESC LIMIT 20';
    return db.prepare(query).all(...params);
}

function getSellerInsights(vendorId) {
    const ads = db.prepare(`
        SELECT COUNT(*) AS ad_count, SUM(COALESCE(views, 0)) AS views,
               SUM(COALESCE(clicks, 0)) AS clicks
        FROM ads WHERE advertiser_id = ? AND (status = 'active' OR status IS NULL)
    `).get(vendorId);

    let reputation = 50;
    try {
        const rep = db.prepare('SELECT trust_score FROM user_reputation WHERE user_id = ?').get(vendorId);
        if (rep) reputation = rep.trust_score;
    } catch (_) {}

    const store = db.prepare(`
        SELECT id, name, view_count FROM stores WHERE owner_id = ? AND deleted_at IS NULL LIMIT 1
    `).get(vendorId);

    return {
        vendor_id: vendorId,
        ad_count: ads?.ad_count || 0,
        total_views: ads?.views || 0,
        total_clicks: ads?.clicks || 0,
        trust_score: reputation,
        store: store || null,
        demand_score: getMarketDemandScore()
    };
}

function getCompetitionScore(category) {
    const count = db.prepare(`
        SELECT COUNT(*) AS c FROM ads WHERE (status = 'active' OR status IS NULL) AND category = ?
    `).get(category)?.c || 0;
    const avgViews = db.prepare(`
        SELECT AVG(COALESCE(views, 0)) AS v FROM ads WHERE (status = 'active' OR status IS NULL) AND category = ?
    `).get(category)?.v || 0;
    return Math.round(Math.min(100, count * 2 + avgViews / 10) * 100) / 100;
}

function getAdminDashboard() {
    return {
        trendingCategories: getTrendingCategories(10),
        trendingProducts: getTrendingProducts(10),
        marketDemand: getMarketDemandScore(),
        priceTrends: getPriceTrends(null),
        searchIntelligence: searchAnalytics.getDashboard(),
        generatedAt: new Date().toISOString()
    };
}

module.exports = {
    getTrendingCategories,
    getTrendingProducts,
    getMarketDemandScore,
    getPriceTrends,
    getSellerInsights,
    getCompetitionScore,
    getAdminDashboard
};
