/**
 * Revenue Analytics (Phase 15.4)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./revenue-platform-schema');

ensureSchema();

function todayDate() {
    return new Date().toISOString().slice(0, 10);
}

function recordDailyRevenue({ subscription = 0, advertising = 0, featured = 0, promotion = 0, order = 0, newCustomers = 0 }) {
    const date = todayDate();
    const total = subscription + advertising + featured + promotion + order;
    db.prepare(`
        INSERT INTO revenue_metrics_daily
            (metric_date, subscription_revenue, advertising_revenue, featured_revenue, promotion_revenue, order_revenue, total_revenue, new_customers)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(metric_date) DO UPDATE SET
            subscription_revenue = subscription_revenue + ?,
            advertising_revenue = advertising_revenue + ?,
            featured_revenue = featured_revenue + ?,
            promotion_revenue = promotion_revenue + ?,
            order_revenue = order_revenue + ?,
            total_revenue = total_revenue + ?,
            new_customers = new_customers + ?
    `).run(date, subscription, advertising, featured, promotion, order, total, newCustomers,
        subscription, advertising, featured, promotion, order, total, newCustomers);
}

function getRevenueBySource(days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const row = db.prepare(`
        SELECT SUM(subscription_revenue) AS subscriptions,
               SUM(advertising_revenue) AS advertising,
               SUM(featured_revenue) AS featured,
               SUM(promotion_revenue) AS promotions,
               SUM(order_revenue) AS orders,
               SUM(total_revenue) AS total
        FROM revenue_metrics_daily WHERE metric_date >= ?
    `).get(since);
    return {
        subscriptions: row?.subscriptions || 0,
        advertising: row?.advertising || 0,
        featured: row?.featured || 0,
        promotions: row?.promotions || 0,
        orders: row?.orders || 0,
        total: row?.total || 0
    };
}

function getSubscriptionRevenue(days = 30) {
    return getRevenueBySource(days).subscriptions;
}

function getAdvertisingRevenue(days = 30) {
    const metrics = getRevenueBySource(days);
    const campaignSpend = db.prepare(`
        SELECT SUM(spend) AS spend, SUM(revenue) AS revenue
        FROM campaign_performance WHERE metric_date >= ?
    `).get(new Date(Date.now() - days * 86400000).toISOString().slice(0, 10));
    return {
        recorded: metrics.advertising,
        campaign_spend: campaignSpend?.spend || 0,
        campaign_attributed_revenue: campaignSpend?.revenue || 0
    };
}

function getPromotionRevenue(days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const row = db.prepare(`
        SELECT SUM(price_paid) AS total FROM seller_promotions
        WHERE created_at >= ? AND deleted_at IS NULL
    `).get(since);
    return row?.total || 0;
}

function getConversionFunnel(days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const perf = db.prepare(`
        SELECT SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(conversions) AS conversions
        FROM campaign_performance WHERE metric_date >= ?
    `).get(since);
    const impressions = perf?.impressions || 0;
    const clicks = perf?.clicks || 0;
    const conversions = perf?.conversions || 0;
    return {
        impressions, clicks, conversions,
        ctr: impressions ? Math.round((clicks / impressions) * 10000) / 100 : 0,
        conversion_rate: clicks ? Math.round((conversions / clicks) * 10000) / 100 : 0
    };
}

function calculateLTV(days = 90) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const row = db.prepare(`
        SELECT SUM(total_revenue) AS revenue, SUM(new_customers) AS customers
        FROM revenue_metrics_daily WHERE metric_date >= ?
    `).get(since);
    const customers = row?.customers || 1;
    return Math.round((row?.revenue || 0) / Math.max(customers, 1) * 100) / 100;
}

function calculateCAC(days = 90) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const adSpend = db.prepare(`
        SELECT SUM(spend) AS spend FROM campaign_performance WHERE metric_date >= ?
    `).get(since)?.spend || 0;
    const customers = db.prepare(`
        SELECT SUM(new_customers) AS c FROM revenue_metrics_daily WHERE metric_date >= ?
    `).get(since)?.c || 1;
    return Math.round(adSpend / Math.max(customers, 1) * 100) / 100;
}

function getSellerROI(vendorId, days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const spend = db.prepare(`
        SELECT SUM(budget_spent) AS s FROM ad_campaigns
        WHERE owner_id = ? AND created_at >= ? AND deleted_at IS NULL
    `).get(vendorId, since)?.s || 0;
    const promoSpend = db.prepare(`
        SELECT SUM(price_paid) AS s FROM seller_promotions
        WHERE owner_id = ? AND created_at >= ? AND deleted_at IS NULL
    `).get(vendorId, since)?.s || 0;
    const revenue = db.prepare(`
        SELECT SUM(revenue) AS r FROM ad_campaigns
        WHERE owner_id = ? AND created_at >= ? AND deleted_at IS NULL
    `).get(vendorId, since)?.r || 0;
    const totalSpend = spend + promoSpend;
    return {
        vendor_id: vendorId,
        spend: totalSpend,
        revenue,
        roi: totalSpend > 0 ? Math.round(((revenue - totalSpend) / totalSpend) * 10000) / 100 : 0
    };
}

function getOverview(days = 30) {
    return {
        revenue_by_source: getRevenueBySource(days),
        funnel: getConversionFunnel(days),
        ltv: calculateLTV(days),
        cac: calculateCAC(days),
        promotion_revenue: getPromotionRevenue(days)
    };
}

module.exports = {
    recordDailyRevenue, getRevenueBySource, getSubscriptionRevenue,
    getAdvertisingRevenue, getPromotionRevenue, getConversionFunnel,
    calculateLTV, calculateCAC, getSellerROI, getOverview
};
