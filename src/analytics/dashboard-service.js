/**
 * Dashboard Aggregation Service (Phase 14.5)
 *
 * Admin, marketplace, revenue, user growth, advertising, and subscription dashboards.
 */
const pool = require('../../db');
const businessMetrics = require('./business-metrics');
const analyticsCache = require('./analytics-cache');
const eventTracker = require('./event-tracker');

async function getOverviewMetrics() {
    const cacheKey = analyticsCache.buildKey('overview');
    return analyticsCache.getOrSet(cacheKey, async () => {
        const [dau, wau, mau, revenue, adsCreated, adsViewed, conversionRate] = await Promise.all([
            Promise.resolve(businessMetrics.getDAU()),
            Promise.resolve(businessMetrics.getWAU()),
            Promise.resolve(businessMetrics.getMAU()),
            businessMetrics.getRevenue(businessMetrics.daysAgo(30)),
            businessMetrics.getAdsCreated(businessMetrics.daysAgo(30)),
            businessMetrics.getAdsViewed(businessMetrics.daysAgo(30)),
            businessMetrics.getConversionRate()
        ]);

        return {
            generatedAt: new Date().toISOString(),
            users: { dau, wau, mau },
            ads: { created: adsCreated, viewed: adsViewed },
            revenue: { total30d: revenue },
            conversions: { clickRate: conversionRate },
            events: eventTracker.getStats()
        };
    }, analyticsCache.getTtl('overview'));
}

async function getUserMetrics() {
    const cacheKey = analyticsCache.buildKey('users');
    return analyticsCache.getOrSet(cacheKey, async () => {
        const stored = businessMetrics.getStoredUserMetrics();
        const live = {
            dau: businessMetrics.getDAU(),
            wau: businessMetrics.getWAU(),
            mau: businessMetrics.getMAU(),
            newRegistrations: await businessMetrics.getNewRegistrations(businessMetrics.daysAgo(7)),
            retentionRate: businessMetrics.getUserRetention(30)
        };
        return {
            generatedAt: new Date().toISOString(),
            live,
            stored: stored || live,
            registrations7d: await businessMetrics.getNewRegistrations(businessMetrics.daysAgo(7)),
            registrations30d: await businessMetrics.getNewRegistrations(businessMetrics.daysAgo(30))
        };
    }, analyticsCache.getTtl('users'));
}

async function getRevenueMetrics() {
    const cacheKey = analyticsCache.buildKey('revenue');
    return analyticsCache.getOrSet(cacheKey, async () => {
        const [total, revenue30d, revenue7d, revenueToday] = await Promise.all([
            businessMetrics.getRevenue(),
            businessMetrics.getRevenue(businessMetrics.daysAgo(30)),
            businessMetrics.getRevenue(businessMetrics.daysAgo(7)),
            businessMetrics.getRevenue(businessMetrics.daysAgo(1))
        ]);

        return {
            generatedAt: new Date().toISOString(),
            total,
            last30Days: revenue30d,
            last7Days: revenue7d,
            last24Hours: revenueToday,
            stored: businessMetrics.getStoredRevenueMetrics(),
            averageOrderValue: revenue30d > 0
                ? Math.round((revenue30d / Math.max(await businessMetrics.getAdsSold(businessMetrics.daysAgo(30)), 1)) * 100) / 100
                : 0
        };
    }, analyticsCache.getTtl('revenue'));
}

async function getAdsMetrics() {
    const cacheKey = analyticsCache.buildKey('ads');
    return analyticsCache.getOrSet(cacheKey, async () => {
        let topAds = [];
        let categoryBreakdown = [];
        try {
            const topResult = await pool.query(`
                SELECT id, title, category, views, clicks, favorites, status
                FROM ads WHERE status = 'active'
                  AND (is_archived IS NULL OR is_archived = false)
                ORDER BY views DESC LIMIT 10
            `);
            topAds = topResult.rows;

            const catResult = await pool.query(`
                SELECT category, COUNT(*) AS count, COALESCE(SUM(views), 0) AS views
                FROM ads WHERE status = 'active'
                GROUP BY category ORDER BY count DESC LIMIT 10
            `);
            categoryBreakdown = catResult.rows;
        } catch (_) {}

        return {
            generatedAt: new Date().toISOString(),
            total: await businessMetrics.getAdsCreated(),
            created30d: await businessMetrics.getAdsCreated(businessMetrics.daysAgo(30)),
            viewed30d: await businessMetrics.getAdsViewed(businessMetrics.daysAgo(30)),
            sold30d: await businessMetrics.getAdsSold(businessMetrics.daysAgo(30)),
            topAds,
            categoryBreakdown,
            dailyMetrics: businessMetrics.getDailyMetrics()
        };
    }, analyticsCache.getTtl('ads'));
}

async function getSubscriptionMetrics() {
    const cacheKey = analyticsCache.buildKey('subscriptions');
    return analyticsCache.getOrSet(cacheKey, async () => {
        const growth30d = await businessMetrics.getSubscriptionGrowth(businessMetrics.daysAgo(30));
        const growth7d = await businessMetrics.getSubscriptionGrowth(businessMetrics.daysAgo(7));

        let activeSubscriptions = 0;
        try {
            const r = await pool.query(
                "SELECT COUNT(*) AS c FROM subscriptions WHERE status = 'active'"
            );
            activeSubscriptions = Number(r.rows[0]?.c) || 0;
        } catch (_) {}

        return {
            generatedAt: new Date().toISOString(),
            activeSubscriptions,
            upgrades7d: growth7d,
            upgrades30d: growth30d,
            upgradeEvents: eventTracker.countEvents(
                eventTracker.EVENT_TYPES.SUBSCRIPTION_UPGRADE,
                businessMetrics.daysAgo(30)
            )
        };
    }, analyticsCache.getTtl('subscriptions'));
}

async function getConversionMetrics() {
    const cacheKey = analyticsCache.buildKey('conversions');
    return analyticsCache.getOrSet(cacheKey, async () => ({
        generatedAt: new Date().toISOString(),
        clickConversionRate: await businessMetrics.getConversionRate(),
        purchaseConversionRate: await businessMetrics.getPurchaseConversionRate(),
        events: {
            adViews: eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_VIEW, businessMetrics.daysAgo(30)),
            adClicks: eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_CLICK, businessMetrics.daysAgo(30)),
            purchases: eventTracker.countEvents(eventTracker.EVENT_TYPES.PURCHASE, businessMetrics.daysAgo(30)),
            searches: eventTracker.countEvents(eventTracker.EVENT_TYPES.SEARCH, businessMetrics.daysAgo(30)),
            favorites: eventTracker.countEvents(eventTracker.EVENT_TYPES.FAVORITE, businessMetrics.daysAgo(30))
        }
    }), analyticsCache.getTtl('conversions'));
}

async function getRetentionMetrics() {
    const cacheKey = analyticsCache.buildKey('retention');
    return analyticsCache.getOrSet(cacheKey, async () => ({
        generatedAt: new Date().toISOString(),
        retention30d: businessMetrics.getUserRetention(30),
        retention7d: businessMetrics.getUserRetention(7),
        dau: businessMetrics.getDAU(),
        wau: businessMetrics.getWAU(),
        mau: businessMetrics.getMAU(),
        stored: businessMetrics.getStoredUserMetrics()
    }), analyticsCache.getTtl('retention'));
}

async function getAdminDashboard() {
    const cacheKey = analyticsCache.buildKey('dashboard', 'admin');
    return analyticsCache.getOrSet(cacheKey, async () => ({
        generatedAt: new Date().toISOString(),
        overview: await getOverviewMetrics(),
        users: await getUserMetrics(),
        revenue: await getRevenueMetrics(),
        ads: await getAdsMetrics(),
        subscriptions: await getSubscriptionMetrics()
    }), analyticsCache.getTtl('dashboard'));
}

async function getMarketplaceDashboard() {
    return {
        generatedAt: new Date().toISOString(),
        ads: await getAdsMetrics(),
        conversions: await getConversionMetrics(),
        revenue: await getRevenueMetrics()
    };
}

module.exports = {
    getOverviewMetrics,
    getUserMetrics,
    getRevenueMetrics,
    getAdsMetrics,
    getSubscriptionMetrics,
    getConversionMetrics,
    getRetentionMetrics,
    getAdminDashboard,
    getMarketplaceDashboard
};
