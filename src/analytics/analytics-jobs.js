/**
 * Analytics Aggregation Jobs (Phase 14.5)
 *
 * Hourly, daily, weekly, and monthly metric aggregation.
 * Uses node-cron via registerCronJobs().
 */
const businessMetrics = require('./business-metrics');
const analyticsCache = require('./analytics-cache');
const eventTracker = require('./event-tracker');

let jobStats = {
    hourly: { lastRun: null, count: 0 },
    daily: { lastRun: null, count: 0 },
    weekly: { lastRun: null, count: 0 },
    monthly: { lastRun: null, count: 0 }
};

async function runHourlyAggregation() {
    await eventTracker.flush();
    const date = businessMetrics.todayDate();
    businessMetrics.saveDailyMetric(date, 'hourly_events', eventTracker.getStats().flushed);
    jobStats.hourly.lastRun = new Date().toISOString();
    jobStats.hourly.count++;
    return { job: 'hourly', date, status: 'completed' };
}

async function runDailyAggregation() {
    await eventTracker.flush();
    const result = await businessMetrics.computeAllMetrics();
    await analyticsCache.invalidateAll();
    jobStats.daily.lastRun = new Date().toISOString();
    jobStats.daily.count++;
    return { job: 'daily', ...result, status: 'completed' };
}

async function runWeeklyAggregation() {
    await eventTracker.flush();
    const date = businessMetrics.todayDate();
    businessMetrics.saveDailyMetric(date, 'weekly_wau', businessMetrics.getWAU());
    businessMetrics.saveDailyMetric(date, 'weekly_retention', businessMetrics.getUserRetention(7));
    await analyticsCache.invalidateMetric('retention');
    jobStats.weekly.lastRun = new Date().toISOString();
    jobStats.weekly.count++;
    return { job: 'weekly', date, wau: businessMetrics.getWAU(), status: 'completed' };
}

async function runMonthlyAggregation() {
    await eventTracker.flush();
    const date = businessMetrics.todayDate();
    businessMetrics.saveDailyMetric(date, 'monthly_mau', businessMetrics.getMAU());
    businessMetrics.saveDailyMetric(date, 'monthly_retention', businessMetrics.getUserRetention(30));
    await analyticsCache.invalidateAll();
    jobStats.monthly.lastRun = new Date().toISOString();
    jobStats.monthly.count++;
    return { job: 'monthly', date, mau: businessMetrics.getMAU(), status: 'completed' };
}

function registerCronJobs(cron) {
    if (!cron || typeof cron.schedule !== 'function') {
        console.warn('[Analytics Jobs] cron not available, jobs not scheduled');
        return;
    }

    cron.schedule('0 * * * *', () => {
        runHourlyAggregation().catch((err) =>
            console.error('[Analytics Jobs] Hourly failed:', err.message)
        );
    });

    cron.schedule('15 0 * * *', () => {
        runDailyAggregation().catch((err) =>
            console.error('[Analytics Jobs] Daily failed:', err.message)
        );
    });

    cron.schedule('30 0 * * 1', () => {
        runWeeklyAggregation().catch((err) =>
            console.error('[Analytics Jobs] Weekly failed:', err.message)
        );
    });

    cron.schedule('0 1 1 * *', () => {
        runMonthlyAggregation().catch((err) =>
            console.error('[Analytics Jobs] Monthly failed:', err.message)
        );
    });

    console.log('[Analytics Jobs] Scheduled: hourly, daily, weekly, monthly');
}

function getJobStats() {
    return { ...jobStats };
}

function resetJobStats() {
    jobStats = {
        hourly: { lastRun: null, count: 0 },
        daily: { lastRun: null, count: 0 },
        weekly: { lastRun: null, count: 0 },
        monthly: { lastRun: null, count: 0 }
    };
}

module.exports = {
    runHourlyAggregation,
    runDailyAggregation,
    runWeeklyAggregation,
    runMonthlyAggregation,
    registerCronJobs,
    getJobStats,
    resetJobStats
};
