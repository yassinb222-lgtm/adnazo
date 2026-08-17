// ============================================
// Analytics Job Handler
// ============================================

const pool = require("../../db");

module.exports = {
    async process(data, job) {
        const { type, period } = data;

        let result = {};

        switch (type) {
            case "daily_summary":
                result = await this.dailySummary();
                break;
            case "ad_performance":
                result = await this.adPerformance(period);
                break;
            case "user_engagement":
                result = await this.userEngagement();
                break;
            default:
                throw new Error(`Unknown analytics type: ${type}`);
        }

        return {
            type,
            period: period || 'daily',
            ...result,
            processedAt: new Date().toISOString()
        };
    },

    async dailySummary() {
        const [users, ads, views, searches, payments] = await Promise.all([
            pool.query("SELECT COUNT(*) as count FROM users WHERE date(created_at) = date('now')"),
            pool.query("SELECT COUNT(*) as count FROM ads WHERE date(created_at) = date('now')"),
            pool.query("SELECT COUNT(*) as count FROM ad_views WHERE date(viewed_at) = date('now')"),
            pool.query("SELECT COUNT(*) as count FROM search_logs WHERE date(created_at) = date('now')"),
            pool.query("SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as revenue FROM payments WHERE status = 'completed' AND date(created_at) = date('now')")
        ]);

        return {
            newUsers: users.rows[0].count,
            newAds: ads.rows[0].count,
            views: views.rows[0].count,
            searches: searches.rows[0].count,
            payments: payments.rows[0].count,
            revenue: payments.rows[0].revenue
        };
    },

    async adPerformance(period = 30) {
        const result = await pool.query(
            `SELECT 
                a.id, a.title, a.category, a.brand,
                a.views, a.favorites,
                COALESCE(ac.clicks, 0) as clicks,
                COALESCE(ai.impressions, 0) as impressions
             FROM ads a
             LEFT JOIN (SELECT ad_id, COUNT(*) as clicks FROM ad_clicks GROUP BY ad_id) ac ON ac.ad_id = a.id
             LEFT JOIN (SELECT ad_id, COUNT(*) as impressions FROM ad_impressions GROUP BY ad_id) ai ON ai.ad_id = a.id
             WHERE a.status = 'active'
             ORDER BY a.views DESC
             LIMIT 100`
        );
        return { topAds: result.rows };
    },

    async userEngagement() {
        const result = await pool.query(
            `SELECT 
                COUNT(DISTINCT user_id) as active_users,
                COUNT(DISTINCT CASE WHEN created_at >= datetime('now', '-7 days') THEN user_id END) as weekly_active,
                (SELECT COUNT(*) FROM favorites) as total_favorites,
                (SELECT COUNT(*) FROM ad_views) as total_views,
                (SELECT COUNT(*) FROM messages WHERE created_at >= datetime('now', '-30 days')) as messages_30d
             FROM ad_views`
        );
        return result.rows[0];
    }
};