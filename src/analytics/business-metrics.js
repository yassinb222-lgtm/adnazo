/**
 * Business Metrics Service (Phase 14.5)
 *
 * Computes DAU/WAU/MAU, ads metrics, revenue, conversions,
 * subscription growth, and user retention.
 */
const { db } = require('../../db');
const pool = require('../../db');
const eventTracker = require('./event-tracker');

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS analytics_daily_metrics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            metric_date DATE NOT NULL, metric_name TEXT NOT NULL,
            metric_value REAL NOT NULL DEFAULT 0, dimensions TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(metric_date, metric_name)
        );
        CREATE TABLE IF NOT EXISTS analytics_revenue_metrics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            metric_date DATE NOT NULL UNIQUE,
            total_revenue REAL DEFAULT 0, transaction_count INTEGER DEFAULT 0,
            subscription_revenue REAL DEFAULT 0, refund_amount REAL DEFAULT 0,
            average_order_value REAL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS analytics_user_metrics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            metric_date DATE NOT NULL UNIQUE,
            dau INTEGER DEFAULT 0, wau INTEGER DEFAULT 0, mau INTEGER DEFAULT 0,
            new_registrations INTEGER DEFAULT 0, active_users INTEGER DEFAULT 0,
            retention_rate REAL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

ensureSchema();

function hoursAgo(h) {
    return new Date(Date.now() - h * 3600000).toISOString();
}

function daysAgo(d) {
    return new Date(Date.now() - d * 86400000).toISOString();
}

function todayDate() {
    return new Date().toISOString().slice(0, 10);
}

function getActiveUsers(periodHours) {
    const since = hoursAgo(periodHours);
    return eventTracker.countUniqueUsers(since);
}

function getDAU() {
    return getActiveUsers(24);
}

function getWAU() {
    return getActiveUsers(24 * 7);
}

function getMAU() {
    return getActiveUsers(24 * 30);
}

async function getAdsCreated(since = null) {
    try {
        if (since) {
            const r = await pool.query(
                'SELECT COUNT(*) AS c FROM ads WHERE created_at >= $1', [since]
            );
            return Number(r.rows[0].c);
        }
        const r = await pool.query('SELECT COUNT(*) AS c FROM ads');
        return Number(r.rows[0].c);
    } catch (_) {
        return eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_VIEW, since);
    }
}

async function getAdsViewed(since = null) {
    if (since) {
        return eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_VIEW, since);
    }
    return eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_VIEW);
}

async function getAdsSold(since = null) {
    try {
        const sql = since
            ? "SELECT COUNT(*) AS c FROM orders WHERE status = 'completed' AND created_at >= $1"
            : "SELECT COUNT(*) AS c FROM orders WHERE status = 'completed'";
        const r = await pool.query(sql, since ? [since] : []);
        return Number(r.rows[0].c);
    } catch (_) {
        return eventTracker.countEvents(eventTracker.EVENT_TYPES.PURCHASE, since);
    }
}

async function getRevenue(since = null) {
    try {
        const sql = since
            ? "SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE status = 'completed' AND created_at >= $1"
            : "SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE status = 'completed'";
        const r = await pool.query(sql, since ? [since] : []);
        return Number(r.rows[0].total) || 0;
    } catch (_) {
        const rows = db.prepare(`
            SELECT device FROM analytics_events
            WHERE event_type = 'purchase' ${since ? 'AND created_at >= ?' : ''}
            ORDER BY id DESC LIMIT 50
        `).all(...(since ? [since] : []));
        let total = 0;
        for (const row of rows) {
            try {
                const meta = JSON.parse(row.device || '{}');
                total += Number(meta.value) || 0;
            } catch (_) {}
        }
        return total;
    }
}

async function getConversionRate(since = daysAgo(30)) {
    const views = eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_VIEW, since);
    const clicks = eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_CLICK, since);
    if (views === 0) return 0;
    return Math.round((clicks / views) * 10000) / 100;
}

async function getPurchaseConversionRate(since = daysAgo(30)) {
    const clicks = eventTracker.countEvents(eventTracker.EVENT_TYPES.AD_CLICK, since);
    const purchases = eventTracker.countEvents(eventTracker.EVENT_TYPES.PURCHASE, since);
    if (clicks === 0) return 0;
    return Math.round((purchases / clicks) * 10000) / 100;
}

async function getSubscriptionGrowth(since = daysAgo(30)) {
    try {
        const r = await pool.query(
            `SELECT COUNT(*) AS c FROM analytics_events
             WHERE event_type = 'subscription_upgrade' AND created_at >= $1`,
            [since]
        );
        return Number(r.rows[0]?.c) || eventTracker.countEvents(
            eventTracker.EVENT_TYPES.SUBSCRIPTION_UPGRADE, since
        );
    } catch (_) {
        return eventTracker.countEvents(eventTracker.EVENT_TYPES.SUBSCRIPTION_UPGRADE, since);
    }
}

function getUserRetention(days = 30) {
    const cohortStart = daysAgo(days * 2);
    const cohortEnd = daysAgo(days);

    const registered = db.prepare(`
        SELECT COUNT(DISTINCT user_id) AS c FROM analytics_events
        WHERE event_type = 'user_registration'
          AND created_at >= ? AND created_at < ?
    `).get(cohortStart, cohortEnd)?.c || 0;

    if (registered === 0) return 0;

    const returned = db.prepare(`
        SELECT COUNT(DISTINCT e.user_id) AS c FROM analytics_events e
        WHERE e.created_at >= ?
          AND e.user_id IN (
              SELECT user_id FROM analytics_events
              WHERE event_type = 'user_registration'
                AND created_at >= ? AND created_at < ?
          )
    `).get(cohortEnd, cohortStart, cohortEnd)?.c || 0;

    return Math.round((returned / registered) * 10000) / 100;
}

async function getNewRegistrations(since = daysAgo(1)) {
    return eventTracker.countEvents(eventTracker.EVENT_TYPES.USER_REGISTRATION, since);
}

function saveDailyMetric(date, name, value, dimensions = null) {
    db.prepare(`
        INSERT INTO analytics_daily_metrics (metric_date, metric_name, metric_value, dimensions)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(metric_date, metric_name) DO UPDATE SET
            metric_value = excluded.metric_value,
            dimensions = excluded.dimensions
    `).run(date, name, value, dimensions ? JSON.stringify(dimensions) : null);
}

function saveUserMetrics(date, metrics) {
    db.prepare(`
        INSERT INTO analytics_user_metrics
            (metric_date, dau, wau, mau, new_registrations, active_users, retention_rate)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(metric_date) DO UPDATE SET
            dau = excluded.dau, wau = excluded.wau, mau = excluded.mau,
            new_registrations = excluded.new_registrations,
            active_users = excluded.active_users,
            retention_rate = excluded.retention_rate
    `).run(
        date, metrics.dau, metrics.wau, metrics.mau,
        metrics.newRegistrations, metrics.activeUsers, metrics.retentionRate
    );
}

async function saveRevenueMetrics(date) {
    const since = date + 'T00:00:00.000Z';
    const until = date + 'T23:59:59.999Z';
    let total = 0;
    let count = 0;
    try {
        const r = await pool.query(
            `SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS c
             FROM orders WHERE status = 'completed'
               AND created_at >= $1 AND created_at <= $2`,
            [since, until]
        );
        total = Number(r.rows[0].total) || 0;
        count = Number(r.rows[0].c) || 0;
    } catch (_) {
        total = 0;
        count = eventTracker.countEvents(eventTracker.EVENT_TYPES.PURCHASE, since);
    }

    db.prepare(`
        INSERT INTO analytics_revenue_metrics
            (metric_date, total_revenue, transaction_count, average_order_value)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(metric_date) DO UPDATE SET
            total_revenue = excluded.total_revenue,
            transaction_count = excluded.transaction_count,
            average_order_value = excluded.average_order_value
    `).run(date, total, count, count > 0 ? total / count : 0);
}

async function computeAllMetrics(date = todayDate()) {
    const dau = getDAU();
    const wau = getWAU();
    const mau = getMAU();
    const newRegs = await getNewRegistrations(daysAgo(1));
    const retention = getUserRetention(30);

    saveUserMetrics(date, {
        dau, wau, mau,
        newRegistrations: newRegs,
        activeUsers: dau,
        retentionRate: retention
    });

    saveDailyMetric(date, 'ads_created', await getAdsCreated(daysAgo(1)));
    saveDailyMetric(date, 'ads_viewed', await getAdsViewed(daysAgo(1)));
    saveDailyMetric(date, 'ads_sold', await getAdsSold(daysAgo(1)));
    saveDailyMetric(date, 'click_conversion_rate', await getConversionRate());
    saveDailyMetric(date, 'purchase_conversion_rate', await getPurchaseConversionRate());
    saveDailyMetric(date, 'subscription_growth', await getSubscriptionGrowth(daysAgo(1)));

    await saveRevenueMetrics(date);

    return { date, dau, wau, mau, retention };
}

function getStoredUserMetrics(date = todayDate()) {
    const row = db.prepare('SELECT * FROM analytics_user_metrics WHERE metric_date = ?').get(date);
    if (!row) return null;
    return {
        date: row.metric_date,
        dau: row.dau,
        wau: row.wau,
        mau: row.mau,
        newRegistrations: row.new_registrations,
        activeUsers: row.active_users,
        retentionRate: row.retention_rate
    };
}

function getStoredRevenueMetrics(date = todayDate()) {
    const row = db.prepare('SELECT * FROM analytics_revenue_metrics WHERE metric_date = ?').get(date);
    if (!row) return null;
    return {
        date: row.metric_date,
        totalRevenue: row.total_revenue,
        transactionCount: row.transaction_count,
        subscriptionRevenue: row.subscription_revenue,
        refundAmount: row.refund_amount,
        averageOrderValue: row.average_order_value
    };
}

function getDailyMetrics(date = todayDate()) {
    return db.prepare(
        'SELECT metric_name, metric_value, dimensions FROM analytics_daily_metrics WHERE metric_date = ?'
    ).all(date).map((r) => ({
        name: r.metric_name,
        value: r.metric_value,
        dimensions: r.dimensions ? JSON.parse(r.dimensions) : null
    }));
}

module.exports = {
    ensureSchema,
    getDAU,
    getWAU,
    getMAU,
    getActiveUsers,
    getAdsCreated,
    getAdsViewed,
    getAdsSold,
    getRevenue,
    getConversionRate,
    getPurchaseConversionRate,
    getSubscriptionGrowth,
    getUserRetention,
    getNewRegistrations,
    saveDailyMetric,
    saveUserMetrics,
    saveRevenueMetrics,
    computeAllMetrics,
    getStoredUserMetrics,
    getStoredRevenueMetrics,
    getDailyMetrics,
    todayDate,
    daysAgo,
    hoursAgo
};
