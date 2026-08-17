/**
 * Seller Insights AI (Phase 15.6)
 * Integrates with Phase 15.4 Revenue Platform.
 */
const { db } = require('../../db');
const storeAnalytics = require('../stores/store-analytics');
const revenueAnalytics = require('../revenue/revenue-analytics');
const promotionRecs = require('./promotion-recommendations');
const aiGovernance = require('./ai-governance');

function analyzeSalesTrend(ownerId, days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const ads = db.prepare(`
        SELECT id, title, views, clicks, created_at FROM ads
        WHERE advertiser_id = ? AND created_at >= ?
    `).all(ownerId, since);
    const totalViews = ads.reduce((s, a) => s + (a.views || 0), 0);
    const totalClicks = ads.reduce((s, a) => s + (a.clicks || 0), 0);
    const trend = totalViews > 100 ? 'growing' : totalViews > 20 ? 'stable' : 'needs_attention';
    return { trend, total_views: totalViews, total_clicks: totalClicks, active_listings: ads.length, period_days: days };
}

function forecastDemand(ownerId, category = null) {
    try {
        const intel = require('../marketplace/intelligence-service');
        const score = intel.getMarketDemandScore(category);
        return {
            category: category || 'General',
            demand_score: score,
            forecast: score > 70 ? 'high' : score > 40 ? 'moderate' : 'low',
            recommendation: score > 60 ? 'Increase inventory in this category' : 'Focus on promotion or pricing'
        };
    } catch (_) {
        return { demand_score: 50, forecast: 'moderate', recommendation: 'Monitor category trends weekly' };
    }
}

function getInventoryAlerts(ownerId) {
    const stores = db.prepare('SELECT id FROM stores WHERE owner_id = ? AND deleted_at IS NULL').all(ownerId);
    const alerts = [];
    for (const store of stores) {
        const low = db.prepare(`
            SELECT name, quantity FROM inventory
            WHERE store_id = ? AND deleted_at IS NULL AND quantity <= 5
        `).all(store.id);
        for (const item of low) {
            alerts.push({ type: 'low_stock', store_id: store.id, product: item.name, quantity: item.quantity });
        }
    }
    if (!alerts.length) alerts.push({ type: 'ok', message: 'No inventory risks detected' });
    return alerts;
}

function getPromotionRecommendations(ownerId, storeId = null) {
    const store = storeId
        ? db.prepare('SELECT id, name FROM stores WHERE id = ? AND owner_id = ?').get(storeId, ownerId)
        : db.prepare('SELECT id, name FROM stores WHERE owner_id = ? LIMIT 1').get(ownerId);
    if (!store) return promotionRecs.getFullRecommendations(ownerId, {});
    return promotionRecs.getFullRecommendations(ownerId, { storeId: store.id });
}

function predictRevenue(ownerId, days = 30) {
    const roi = revenueAnalytics.getSellerROI(ownerId, days);
    const trend = analyzeSalesTrend(ownerId, days);
    const multiplier = trend.trend === 'growing' ? 1.15 : trend.trend === 'stable' ? 1.0 : 0.85;
    const forecast = Math.round((roi.revenue || trend.total_clicks * 10) * multiplier * 100) / 100;
    return {
        current_revenue: roi.revenue,
        spend: roi.spend,
        roi_percent: roi.roi,
        forecast_next_period: forecast,
        confidence: trend.active_listings > 3 ? 0.75 : 0.5
    };
}

function getSellerInsights(ownerId) {
    aiGovernance.trackCost(ownerId, 'insights');
    let dashboard = [];
    try { dashboard = storeAnalytics.getSellerDashboard(ownerId); } catch (_) {}

    const sales = analyzeSalesTrend(ownerId);
    const demand = forecastDemand(ownerId, dashboard[0]?.top_products?.[0]?.name ? null : null);
    const alerts = getInventoryAlerts(ownerId);
    const promotions = getPromotionRecommendations(ownerId);
    const revenue = predictRevenue(ownerId);

    return {
        owner_id: ownerId,
        sales_trend: sales.trend,
        sales,
        demand_forecast: demand,
        inventory_alerts: alerts,
        promotion_recommendations: promotions,
        revenue_forecast: revenue.forecast_next_period,
        revenue,
        store_dashboard: dashboard
    };
}

module.exports = {
    analyzeSalesTrend, forecastDemand, getInventoryAlerts,
    getPromotionRecommendations, predictRevenue, getSellerInsights
};
