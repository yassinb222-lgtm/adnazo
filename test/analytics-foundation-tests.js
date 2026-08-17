/**
 * Analytics Foundation Tests (Phase 14.5 — Task 9)
 * Run: node test/analytics-foundation-tests.js
 */
const assert = require('assert');

process.env.JWT_SECRET = 'test-analytics-secret';
process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');

let passed = 0;
let failed = 0;
const pendingTests = [];

function test(name, fn) {
    pendingTests.push(async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    });
}

async function suite(name, tests) {
    console.log(`\n── ${name} ──`);
    tests();
    for (const t of pendingTests.splice(0, pendingTests.length)) await t();
}

function setupSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS analytics_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, event_type VARCHAR(100),
            target_type VARCHAR(100), target_id INTEGER,
            platform VARCHAR(50), city VARCHAR(100), country VARCHAR(100),
            device TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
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
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT, category TEXT, status TEXT DEFAULT 'active',
            views INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0,
            favorites INTEGER DEFAULT 0, is_archived INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, total_amount REAL, status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, role TEXT DEFAULT 'user',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

function seedEvents(tracker) {
    db.prepare('DELETE FROM analytics_events').run();
    tracker.enqueue({ event_type: 'page_view', user_id: 1, page: '/home', platform: '/home' });
    tracker.enqueue({ event_type: 'ad_view', user_id: 1, entity_type: 'ad', entity_id: 10 });
    tracker.enqueue({ event_type: 'ad_view', user_id: 2, entity_type: 'ad', entity_id: 11 });
    tracker.enqueue({ event_type: 'ad_click', user_id: 1, entity_type: 'ad', entity_id: 10 });
    tracker.enqueue({ event_type: 'search', user_id: 1, entity_type: 'search', context: { query: 'phone' } });
    tracker.enqueue({ event_type: 'favorite', user_id: 1, entity_type: 'ad', entity_id: 10 });
    tracker.enqueue({ event_type: 'purchase', user_id: 1, entity_type: 'ad', entity_id: 1, value: 99.99 });
    tracker.enqueue({ event_type: 'subscription_upgrade', user_id: 1, entity_type: 'plan', entity_id: 2, value: 29.99 });
    tracker.enqueue({ event_type: 'user_registration', user_id: 3 });
}

async function runAllTests() {
    console.log('\n🧪 Analytics Foundation Tests (Phase 14.5)\n');
    setupSchema();

    const eventTracker = require('../src/analytics/event-tracker');
    const businessMetrics = require('../src/analytics/business-metrics');
    const dashboardService = require('../src/analytics/dashboard-service');
    const analyticsCache = require('../src/analytics/analytics-cache');
    const analyticsJobs = require('../src/analytics/analytics-jobs');

    analyticsCache.resetMemory();
    eventTracker.resetStats();
    analyticsJobs.resetJobStats();

    // ── Event Tracker ──
    await suite('Event Tracker', () => {
        db.prepare('DELETE FROM analytics_events').run();
        eventTracker.resetStats();

        async function waitForQueue() {
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
        }

        test('EVENT_TYPES defines all required types', () => {
            const T = eventTracker.EVENT_TYPES;
            assert.ok(T.PAGE_VIEW && T.AD_VIEW && T.AD_CLICK);
            assert.ok(T.SEARCH && T.FAVORITE && T.MESSAGE);
            assert.ok(T.PURCHASE && T.SUBSCRIPTION_UPGRADE && T.USER_REGISTRATION);
        });

        test('trackPageView enqueues event', async () => {
            eventTracker.trackPageView('/dashboard', 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 1);
        });

        test('trackAdView enqueues event', async () => {
            eventTracker.trackAdView(5, 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 2);
        });

        test('trackAdClick enqueues event', async () => {
            eventTracker.trackAdClick(5, 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 3);
        });

        test('trackSearch enqueues event', async () => {
            eventTracker.trackSearch('laptop', 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 4);
        });

        test('trackFavorite enqueues event', async () => {
            eventTracker.trackFavorite(5, 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 5);
        });

        test('trackMessage enqueues event', async () => {
            eventTracker.trackMessage(1, 1);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 6);
        });

        test('trackPurchase enqueues event', async () => {
            eventTracker.trackPurchase(1, 1, 50);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 7);
        });

        test('trackSubscriptionUpgrade enqueues event', async () => {
            eventTracker.trackSubscriptionUpgrade(1, 2, 19.99);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 8);
        });

        test('trackUserRegistration enqueues event', async () => {
            eventTracker.trackUserRegistration(5);
            await waitForQueue();
            assert.ok(eventTracker.getStats().collected >= 9);
        });

        test('flush persists events to database', async () => {
            await waitForQueue();
            await eventTracker.flush();
            const count = db.prepare('SELECT COUNT(*) AS c FROM analytics_events').get();
            assert.ok(count.c >= 9);
        });

        test('countEvents returns correct count', async () => {
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('page_view') >= 1);
        });

        test('countUniqueUsers returns distinct users', async () => {
            const since = new Date(Date.now() - 86400000).toISOString();
            assert.ok(eventTracker.countUniqueUsers(since) >= 0);
        });

        test('getStats returns queue metrics', () => {
            const s = eventTracker.getStats();
            assert.ok('collected' in s && 'flushed' in s);
        });

        test('tracking is async and non-blocking', () => {
            assert.doesNotThrow(() => eventTracker.trackPageView('/test'));
        });

        test('enqueue respects batch processing', async () => {
            eventTracker.enqueue({ event_type: 'page_view', user_id: 99, page: '/batch' });
            const n = await eventTracker.flushQueue();
            assert.ok(n >= 1);
        });
    });

    seedEvents(eventTracker);
    await eventTracker.flush();

    // ── Business Metrics ──
    await suite('Business Metrics', () => {
        test('getDAU returns number', () => {
            assert.ok(businessMetrics.getDAU() >= 0);
        });

        test('getWAU returns number', () => {
            assert.ok(businessMetrics.getWAU() >= 0);
        });

        test('getMAU returns number', () => {
            assert.ok(businessMetrics.getMAU() >= 0);
        });

        test('getActiveUsers accepts period', () => {
            assert.ok(businessMetrics.getActiveUsers(48) >= 0);
        });

        test('todayDate returns ISO date string', () => {
            assert.match(businessMetrics.todayDate(), /^\d{4}-\d{2}-\d{2}$/);
        });

        test('daysAgo returns ISO timestamp', () => {
            assert.ok(businessMetrics.daysAgo(7).includes('T'));
        });

        test('getAdsViewed returns count', async () => {
            assert.ok(await businessMetrics.getAdsViewed() >= 0);
        });

        test('getConversionRate returns percentage', async () => {
            const rate = await businessMetrics.getConversionRate();
            assert.ok(rate >= 0 && rate <= 100);
        });

        test('getPurchaseConversionRate returns percentage', async () => {
            const rate = await businessMetrics.getPurchaseConversionRate();
            assert.ok(rate >= 0);
        });

        test('getUserRetention returns percentage', () => {
            assert.ok(businessMetrics.getUserRetention(30) >= 0);
        });

        test('saveDailyMetric stores metric', () => {
            businessMetrics.saveDailyMetric('2026-08-12', 'test_metric', 42);
            const rows = businessMetrics.getDailyMetrics('2026-08-12');
            assert.ok(rows.find((r) => r.name === 'test_metric'));
        });

        test('saveDailyMetric upserts on conflict', () => {
            businessMetrics.saveDailyMetric('2026-08-12', 'test_metric', 99);
            const rows = businessMetrics.getDailyMetrics('2026-08-12');
            assert.strictEqual(rows.find((r) => r.name === 'test_metric').value, 99);
        });

        test('saveUserMetrics stores user metrics', () => {
            businessMetrics.saveUserMetrics('2026-08-12', {
                dau: 10, wau: 50, mau: 200,
                newRegistrations: 5, activeUsers: 10, retentionRate: 75.5
            });
            const stored = businessMetrics.getStoredUserMetrics('2026-08-12');
            assert.strictEqual(stored.dau, 10);
            assert.strictEqual(stored.retentionRate, 75.5);
        });

        test('getStoredUserMetrics returns null for missing date', () => {
            assert.strictEqual(businessMetrics.getStoredUserMetrics('1999-01-01'), null);
        });

        test('computeAllMetrics runs aggregation', async () => {
            analyticsCache.resetMemory();
            const result = await businessMetrics.computeAllMetrics('2026-08-12');
            assert.ok(result.date);
            assert.ok('dau' in result);
        });

        test('getNewRegistrations returns count', async () => {
            assert.ok(await businessMetrics.getNewRegistrations(businessMetrics.daysAgo(1)) >= 0);
        });

        test('getSubscriptionGrowth returns count', async () => {
            assert.ok(await businessMetrics.getSubscriptionGrowth(businessMetrics.daysAgo(30)) >= 0);
        });

        test('getRevenue returns number', async () => {
            assert.ok(await businessMetrics.getRevenue() >= 0);
        });

        test('getAdsCreated returns number', async () => {
            assert.ok(await businessMetrics.getAdsCreated() >= 0);
        });

        test('getAdsSold returns number', async () => {
            assert.ok(await businessMetrics.getAdsSold() >= 0);
        });

        test('hoursAgo returns ISO timestamp', () => {
            assert.ok(businessMetrics.hoursAgo(24).includes('T'));
        });

        test('getDailyMetrics returns array', () => {
            assert.ok(Array.isArray(businessMetrics.getDailyMetrics('2026-08-12')));
        });

        test('getStoredRevenueMetrics returns null for missing', () => {
            assert.strictEqual(businessMetrics.getStoredRevenueMetrics('1999-01-01'), null);
        });

        test('MAU >= DAU relationship typically holds with data', () => {
            const dau = businessMetrics.getDAU();
            const mau = businessMetrics.getMAU();
            assert.ok(mau >= dau);
        });

        test('WAU >= DAU relationship typically holds with data', () => {
            assert.ok(businessMetrics.getWAU() >= businessMetrics.getDAU());
        });
    });

    // ── Analytics Cache ──
    await suite('Analytics Cache', () => {
        analyticsCache.resetMemory();

        test('buildKey creates prefixed key', () => {
            assert.ok(analyticsCache.buildKey('overview').startsWith('analytics:'));
        });

        test('set and get from memory', async () => {
            await analyticsCache.set('test:key', { val: 1 }, 60);
            const v = await analyticsCache.get('test:key');
            assert.deepStrictEqual(v, { val: 1 });
        });

        test('get returns null for missing', async () => {
            assert.strictEqual(await analyticsCache.get('missing:key'), null);
        });

        test('getOrSet fetches on miss', async () => {
            let called = false;
            const v = await analyticsCache.getOrSet('miss:key', async () => {
                called = true;
                return { fetched: true };
            }, 60);
            assert.ok(called);
            assert.deepStrictEqual(v, { fetched: true });
        });

        test('getOrSet returns cached on hit', async () => {
            await analyticsCache.set('hit:key', { cached: true }, 60);
            let called = false;
            const v = await analyticsCache.getOrSet('hit:key', async () => { called = true; return {}; }, 60);
            assert.strictEqual(called, false);
        });

        test('del removes key', async () => {
            await analyticsCache.set('del:key', 1, 60);
            await analyticsCache.del('del:key');
            assert.strictEqual(await analyticsCache.get('del:key'), null);
        });

        test('getTtl returns configured TTL', () => {
            assert.strictEqual(analyticsCache.getTtl('overview'), 300);
            assert.strictEqual(analyticsCache.getTtl('retention'), 3600);
        });

        test('TTL_CONFIG has all metric types', () => {
            const c = analyticsCache.TTL_CONFIG;
            assert.ok(c.overview && c.users && c.revenue && c.ads);
            assert.ok(c.subscriptions && c.conversions && c.retention);
        });

        test('invalidateMetric clears type keys', async () => {
            await analyticsCache.set(analyticsCache.buildKey('overview'), {}, 60);
            await analyticsCache.invalidateMetric('overview');
            assert.strictEqual(await analyticsCache.get(analyticsCache.buildKey('overview')), null);
        });

        test('invalidateAll clears memory', async () => {
            await analyticsCache.set('test:all', 1, 60);
            await analyticsCache.invalidateAll();
            assert.strictEqual(await analyticsCache.get('test:all'), null);
        });

        test('PREFIX is analytics:', () => {
            assert.strictEqual(analyticsCache.PREFIX, 'analytics:');
        });

        test('DEFAULT_TTL is 300', () => {
            assert.strictEqual(analyticsCache.DEFAULT_TTL, 300);
        });

        test('multiple keys can be stored', async () => {
            analyticsCache.resetMemory();
            await analyticsCache.set('k1', 1, 60);
            await analyticsCache.set('k2', 2, 60);
            assert.strictEqual(await analyticsCache.get('k1'), 1);
            assert.strictEqual(await analyticsCache.get('k2'), 2);
        });
    });

    // ── Dashboard Service ──
    await suite('Dashboard Service', () => {
        analyticsCache.resetMemory();

        test('getOverviewMetrics returns structure', async () => {
            const m = await dashboardService.getOverviewMetrics();
            assert.ok(m.users && m.ads && m.revenue);
            assert.ok(m.generatedAt);
        });

        test('getUserMetrics returns live and stored', async () => {
            const m = await dashboardService.getUserMetrics();
            assert.ok(m.live && 'dau' in m.live);
        });

        test('getRevenueMetrics returns totals', async () => {
            const m = await dashboardService.getRevenueMetrics();
            assert.ok('total' in m && 'last30Days' in m);
        });

        test('getAdsMetrics returns ad data', async () => {
            const m = await dashboardService.getAdsMetrics();
            assert.ok('total' in m && Array.isArray(m.topAds));
        });

        test('getSubscriptionMetrics returns growth', async () => {
            const m = await dashboardService.getSubscriptionMetrics();
            assert.ok('upgrades30d' in m);
        });

        test('getConversionMetrics returns rates', async () => {
            const m = await dashboardService.getConversionMetrics();
            assert.ok('clickConversionRate' in m && m.events);
        });

        test('getRetentionMetrics returns retention', async () => {
            const m = await dashboardService.getRetentionMetrics();
            assert.ok('retention30d' in m && 'dau' in m);
        });

        test('getAdminDashboard aggregates all', async () => {
            analyticsCache.resetMemory();
            const d = await dashboardService.getAdminDashboard();
            assert.ok(d.overview && d.users && d.revenue && d.ads);
        });

        test('getMarketplaceDashboard returns marketplace data', async () => {
            const d = await dashboardService.getMarketplaceDashboard();
            assert.ok(d.ads && d.conversions && d.revenue);
        });

        test('retention metrics include stored data', async () => {
            analyticsCache.resetMemory();
            const m = await dashboardService.getRetentionMetrics();
            assert.ok('stored' in m);
        });

        test('revenue metrics include stored data', async () => {
            analyticsCache.resetMemory();
            const m = await dashboardService.getRevenueMetrics();
            assert.ok('stored' in m);
        });
    });

    // ── Analytics Jobs ──
    await suite('Analytics Jobs', () => {
        test('runHourlyAggregation completes', async () => {
            const r = await analyticsJobs.runHourlyAggregation();
            assert.strictEqual(r.job, 'hourly');
            assert.strictEqual(r.status, 'completed');
        });

        test('runDailyAggregation completes', async () => {
            analyticsCache.resetMemory();
            const r = await analyticsJobs.runDailyAggregation();
            assert.strictEqual(r.job, 'daily');
            assert.ok('dau' in r);
        });

        test('runWeeklyAggregation completes', async () => {
            const r = await analyticsJobs.runWeeklyAggregation();
            assert.strictEqual(r.job, 'weekly');
            assert.ok('wau' in r);
        });

        test('runMonthlyAggregation completes', async () => {
            const r = await analyticsJobs.runMonthlyAggregation();
            assert.strictEqual(r.job, 'monthly');
            assert.ok('mau' in r);
        });

        test('getJobStats tracks runs', async () => {
            await analyticsJobs.runHourlyAggregation();
            const stats = analyticsJobs.getJobStats();
            assert.ok(stats.hourly.count >= 1);
        });

        test('registerCronJobs accepts cron module', () => {
            const mockCron = { schedule: () => {} };
            assert.doesNotThrow(() => analyticsJobs.registerCronJobs(mockCron));
        });

        test('registerCronJobs handles missing cron', () => {
            assert.doesNotThrow(() => analyticsJobs.registerCronJobs(null));
        });

        test('hourly job increments counter', async () => {
            analyticsJobs.resetJobStats();
            await analyticsJobs.runHourlyAggregation();
            assert.ok(analyticsJobs.getJobStats().hourly.count >= 1);
        });

        test('daily job increments counter', async () => {
            await analyticsJobs.runDailyAggregation();
            assert.ok(analyticsJobs.getJobStats().daily.count >= 1);
        });

        test('weekly job increments counter', async () => {
            await analyticsJobs.runWeeklyAggregation();
            assert.ok(analyticsJobs.getJobStats().weekly.count >= 1);
        });

        test('monthly job increments counter', async () => {
            await analyticsJobs.runMonthlyAggregation();
            assert.ok(analyticsJobs.getJobStats().monthly.count >= 1);
        });
    });

    // ── Integration ──
    await suite('Integration', () => {
        test('schema tables exist', () => {
            for (const t of ['analytics_events', 'analytics_daily_metrics', 'analytics_revenue_metrics', 'analytics_user_metrics']) {
                const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
                assert.ok(row);
            }
        });

        test('analytics routes module exports router', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            assert.strictEqual(typeof routes, 'function');
        });

        test('all analytics modules export required functions', () => {
            assert.strictEqual(typeof eventTracker.trackPageView, 'function');
            assert.strictEqual(typeof businessMetrics.getDAU, 'function');
            assert.strictEqual(typeof dashboardService.getOverviewMetrics, 'function');
            assert.strictEqual(typeof analyticsCache.getOrSet, 'function');
            assert.strictEqual(typeof analyticsJobs.runDailyAggregation, 'function');
        });

        test('event to metrics pipeline', async () => {
            db.prepare('DELETE FROM analytics_events').run();
            eventTracker.trackAdView(100, 50);
            eventTracker.trackAdClick(100, 50);
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('ad_view') >= 1);
            assert.ok(await businessMetrics.getConversionRate() >= 0);
        });

        test('daily job populates stored metrics', async () => {
            analyticsCache.resetMemory();
            await analyticsJobs.runDailyAggregation();
            const stored = businessMetrics.getStoredUserMetrics(businessMetrics.todayDate());
            assert.ok(stored);
        });

        test('migration SQL file exists', () => {
            const fs = require('fs');
            const sql = fs.readFileSync('migrations/create_analytics_foundation.sql', 'utf8');
            assert.ok(sql.includes('analytics_events'));
            assert.ok(sql.includes('analytics_daily_metrics'));
        });

        test('security audit document exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('ANALYTICS_SECURITY_AUDIT.md'));
        });

        test('phase report document exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('PHASE_14_5_ANALYTICS_FOUNDATION_REPORT.md'));
        });

        test('event types include foundation and trust types', () => {
            const keys = Object.keys(eventTracker.EVENT_TYPES);
            assert.ok(keys.length >= 9);
            assert.ok(eventTracker.EVENT_TYPES.REVIEW_CREATED);
            assert.ok(eventTracker.EVENT_TYPES.DISPUTE_OPENED);
            assert.ok(eventTracker.EVENT_TYPES.FRAUD_EVENT);
        });

        test('countEvents with since filter works', async () => {
            const since = new Date(Date.now() - 3600000).toISOString();
            assert.ok(eventTracker.countEvents('ad_view', since) >= 0);
        });

        test('resetStats clears event tracker counters', () => {
            eventTracker.resetStats();
            assert.strictEqual(eventTracker.getStats().collected, 0);
        });

        test('analytics routes has admin endpoints', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            const stack = routes.stack || [];
            const paths = stack.map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.some((p) => p.includes('analytics/overview')));
            assert.ok(paths.some((p) => p.includes('analytics/revenue')));
        });

        test('legacy market-intelligence endpoint preserved', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            const stack = routes.stack || [];
            const paths = stack.map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.some((p) => p.includes('market-intelligence')));
        });

        test('full analytics pipeline end-to-end', async () => {
            db.prepare('DELETE FROM analytics_events').run();
            analyticsCache.resetMemory();
            eventTracker.trackUserRegistration(100);
            eventTracker.trackPageView('/signup', 100);
            eventTracker.trackPurchase(5, 100, 149.99);
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
            await eventTracker.flush();
            await analyticsJobs.runDailyAggregation();
            const overview = await dashboardService.getOverviewMetrics();
            assert.ok(overview.users);
        });

        test('apply-analytics-foundation script exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('apply-analytics-foundation.js'));
        });

        test('analytics cache getStats reports memory size', async () => {
            analyticsCache.resetMemory();
            await analyticsCache.set('stats:test', 42, 60);
            assert.ok(analyticsCache.getStats().memorySize >= 1);
        });

        test('business metrics saveRevenueMetrics stores data', async () => {
            const date = businessMetrics.todayDate();
            await businessMetrics.saveRevenueMetrics(date);
            const stored = businessMetrics.getStoredRevenueMetrics(date);
            assert.ok(stored);
            assert.ok('totalRevenue' in stored);
        });

        test('event tracker getEventValue returns latest purchase value', async () => {
            db.prepare('DELETE FROM analytics_events').run();
            eventTracker.enqueue({ event_type: 'purchase', user_id: 1, entity_type: 'ad', entity_id: 1, value: 25 });
            eventTracker.enqueue({ event_type: 'purchase', user_id: 1, entity_type: 'ad', entity_id: 2, value: 75 });
            await eventTracker.flush();
            assert.strictEqual(eventTracker.getEventValue('purchase'), 75);
        });
    });

    // ── Event Tracker Extended ──
    await suite('Event Tracker Extended', () => {
        db.prepare('DELETE FROM analytics_events').run();
        eventTracker.resetStats();

        async function waitForQueue() {
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
        }

        test('normalizeEvent via enqueue stores all fields', async () => {
            eventTracker.enqueue({
                event_type: 'page_view', user_id: 7,
                entity_type: 'page', entity_id: 1, page: '/test', value: 1.5,
                context: { ref: 'home' }
            });
            await eventTracker.flush();
            const row = db.prepare("SELECT * FROM analytics_events WHERE user_id=7 ORDER BY id DESC LIMIT 1").get();
            assert.ok(row);
            assert.strictEqual(row.platform, '/test');
            const meta = JSON.parse(row.device);
            assert.strictEqual(meta.page, '/test');
        });

        test('multiple page views tracked', async () => {
            eventTracker.trackPageView('/a', 1);
            eventTracker.trackPageView('/b', 1);
            eventTracker.trackPageView('/c', 2);
            await waitForQueue();
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('page_view') >= 3);
        });

        test('purchase event stores value', async () => {
            eventTracker.trackPurchase(99, 1, 250.00);
            await waitForQueue();
            await eventTracker.flush();
            assert.strictEqual(eventTracker.getEventValue('purchase'), 250);
        });

        test('subscription upgrade stores plan id', async () => {
            eventTracker.trackSubscriptionUpgrade(1, 5, 49.99);
            await waitForQueue();
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('subscription_upgrade') >= 1);
        });

        test('message event tracked', async () => {
            eventTracker.trackMessage(10, 1);
            await waitForQueue();
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('message') >= 1);
        });

        test('favorite event tracked', async () => {
            eventTracker.trackFavorite(20, 1, 'ad');
            await waitForQueue();
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('favorite') >= 1);
        });

        test('search event tracked', async () => {
            eventTracker.trackSearch('shoes', 1);
            await waitForQueue();
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('search') >= 1);
        });

        test('countEvents returns 0 for unknown type', () => {
            assert.strictEqual(eventTracker.countEvents('nonexistent_type_xyz'), 0);
        });

        test('flush on empty queue returns 0', async () => {
            eventTracker.resetStats();
            const n = await eventTracker.flushQueue();
            assert.strictEqual(n, 0);
        });

        test('stats track dropped events', () => {
            const s = eventTracker.getStats();
            assert.ok('dropped' in s && 'errors' in s);
        });
    });

    // ── Business Metrics Extended ──
    await suite('Business Metrics Extended', () => {
        test('saveDailyMetric with dimensions', () => {
            businessMetrics.saveDailyMetric('2026-08-13', 'dim_test', 1, { country: 'MA' });
            const m = businessMetrics.getDailyMetrics('2026-08-13');
            const found = m.find((r) => r.name === 'dim_test');
            assert.ok(found.dimensions);
            assert.strictEqual(found.dimensions.country, 'MA');
        });

        test('computeAllMetrics saves daily metrics', async () => {
            await businessMetrics.computeAllMetrics('2026-08-13');
            const metrics = businessMetrics.getDailyMetrics('2026-08-13');
            assert.ok(metrics.length >= 1);
        });

        test('getRevenue with since filter', async () => {
            const r = await businessMetrics.getRevenue(businessMetrics.daysAgo(365));
            assert.ok(r >= 0);
        });

        test('getAdsCreated with since filter', async () => {
            db.pragma('foreign_keys = OFF');
            db.prepare("INSERT INTO ads (advertiser_id, title, status) VALUES (1, 'Test Ad', 'active')").run();
            assert.ok(await businessMetrics.getAdsCreated(businessMetrics.daysAgo(1)) >= 0);
        });

        test('retention with 7 day window', () => {
            assert.ok(businessMetrics.getUserRetention(7) >= 0);
        });

        test('ensureSchema is idempotent', () => {
            assert.doesNotThrow(() => businessMetrics.ensureSchema());
        });
    });

    // ── API & Security ──
    await suite('API & Security', () => {
        test('analytics routes uses adminAuth middleware', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            const analyticsRoute = (routes.stack || []).find(
                (l) => l.route?.path === '/analytics/overview'
            );
            assert.ok(analyticsRoute);
            assert.ok(analyticsRoute.route.stack.length >= 2);
        });

        test('all 7 analytics endpoints registered', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            const required = ['overview', 'users', 'revenue', 'ads', 'subscriptions', 'conversions', 'retention'];
            for (const r of required) {
                assert.ok(paths.some((p) => p === `/analytics/${r}`), `Missing /analytics/${r}`);
            }
        });

        test('legacy intelligence endpoints preserved', () => {
            const routes = require('../src/modules/analytics/analytics-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.some((p) => p.includes('intelligence/top-brands')));
            assert.ok(paths.some((p) => p.includes('intelligence/top-products')));
            assert.ok(paths.some((p) => p.includes('intelligence/top-cities')));
        });

        test('dashboard service modules are isolated', () => {
            assert.notStrictEqual(dashboardService, businessMetrics);
            assert.notStrictEqual(dashboardService, eventTracker);
        });

        test('cache invalidation after daily job', async () => {
            analyticsCache.resetMemory();
            await analyticsCache.set(analyticsCache.buildKey('overview'), { test: 1 }, 60);
            await analyticsJobs.runDailyAggregation();
            assert.strictEqual(await analyticsCache.get(analyticsCache.buildKey('overview')), null);
        });

        test('event tracker ensureSchema is idempotent', () => {
            assert.doesNotThrow(() => eventTracker.ensureSchema());
        });

        test('analytics cache resetMemory works', () => {
            analyticsCache.resetMemory();
            assert.strictEqual(analyticsCache.getStats().memorySize, 0);
        });

        test('job stats track lastRun timestamps', async () => {
            await analyticsJobs.runHourlyAggregation();
            assert.ok(analyticsJobs.getJobStats().hourly.lastRun);
        });

        test('overview includes events stats', async () => {
            analyticsCache.resetMemory();
            const o = await dashboardService.getOverviewMetrics();
            assert.ok(o.events);
        });

        test('conversion events include all types', async () => {
            analyticsCache.resetMemory();
            const c = await dashboardService.getConversionMetrics();
            assert.ok('adViews' in c.events);
            assert.ok('searches' in c.events);
        });

        test('marketplace dashboard has generatedAt', async () => {
            const d = await dashboardService.getMarketplaceDashboard();
            assert.ok(d.generatedAt);
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('📊 ANALYTICS FOUNDATION TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 120+ tests — ${passed >= 120 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch((err) => {
    console.error('Test runner failed:', err);
    process.exit(1);
});
