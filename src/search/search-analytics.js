/**
 * Search Analytics (Phase 15.3)
 * Integrates with Phase 14.5 analytics foundation.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./discovery-platform-schema');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

function todayDate() {
    return new Date().toISOString().slice(0, 10);
}

function recordSearchMetric(query, { resultsCount = 0, clicked = false, converted = false, revenue = 0 } = {}) {
    const date = todayDate();
    const isZero = resultsCount === 0;

    db.prepare(`
        INSERT INTO search_analytics_daily (query, search_count, zero_result_count, click_count, conversion_count, revenue, metric_date)
        VALUES (?, 1, ?, ?, ?, ?, ?)
        ON CONFLICT(query, metric_date) DO UPDATE SET
            search_count = search_count + 1,
            zero_result_count = zero_result_count + ?,
            click_count = click_count + ?,
            conversion_count = conversion_count + ?,
            revenue = revenue + ?
    `).run(
        query, isZero ? 1 : 0, clicked ? 1 : 0, converted ? 1 : 0, revenue, date,
        isZero ? 1 : 0, clicked ? 1 : 0, converted ? 1 : 0, revenue
    );

    if (isZero) eventTracker.trackSearchZeroResults(query);
    if (clicked) eventTracker.trackSearchClick(query);
    if (converted) eventTracker.trackSearchConversion(query, revenue);
}

function getTopSearches(limit = 20, days = 7) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return db.prepare(`
        SELECT query, SUM(search_count) AS searches, SUM(click_count) AS clicks,
               SUM(conversion_count) AS conversions, SUM(revenue) AS revenue
        FROM search_analytics_daily WHERE metric_date >= ?
        GROUP BY query ORDER BY searches DESC LIMIT ?
    `).all(since, limit);
}

function getZeroResultSearches(limit = 20, days = 7) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return db.prepare(`
        SELECT query, SUM(zero_result_count) AS zero_count
        FROM search_analytics_daily WHERE metric_date >= ? AND zero_result_count > 0
        GROUP BY query ORDER BY zero_count DESC LIMIT ?
    `).all(since, limit);
}

function getTrendingKeywords(limit = 20) {
    const today = todayDate();
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    return db.prepare(`
        SELECT t.query,
            COALESCE(t.search_count, 0) AS today_count,
            COALESCE(y.search_count, 0) AS yesterday_count,
            COALESCE(t.search_count, 0) - COALESCE(y.search_count, 0) AS growth
        FROM search_analytics_daily t
        LEFT JOIN search_analytics_daily y ON y.query = t.query AND y.metric_date = ?
        WHERE t.metric_date = ?
        ORDER BY growth DESC, today_count DESC LIMIT ?
    `).all(yesterday, today, limit);
}

function getSearchCTR(query = null, days = 7) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    if (query) {
        const row = db.prepare(`
            SELECT SUM(search_count) AS searches, SUM(click_count) AS clicks
            FROM search_analytics_daily WHERE query = ? AND metric_date >= ?
        `).get(query, since);
        const searches = row?.searches || 0;
        return searches ? Math.round((row.clicks / searches) * 10000) / 100 : 0;
    }
    const row = db.prepare(`
        SELECT SUM(search_count) AS searches, SUM(click_count) AS clicks
        FROM search_analytics_daily WHERE metric_date >= ?
    `).get(since);
    return row.searches ? Math.round((row.clicks / row.searches) * 10000) / 100 : 0;
}

function getRevenueAttribution(days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return db.prepare(`
        SELECT query, SUM(revenue) AS revenue, SUM(conversion_count) AS conversions
        FROM search_analytics_daily WHERE metric_date >= ? AND revenue > 0
        GROUP BY query ORDER BY revenue DESC
    `).all(since);
}

function getDashboard() {
    return {
        topSearches: getTopSearches(10),
        zeroResults: getZeroResultSearches(10),
        trending: getTrendingKeywords(10),
        overallCTR: getSearchCTR(null, 7),
        revenueAttribution: getRevenueAttribution(7)
    };
}

module.exports = {
    recordSearchMetric,
    getTopSearches,
    getZeroResultSearches,
    getTrendingKeywords,
    getSearchCTR,
    getRevenueAttribution,
    getDashboard
};
