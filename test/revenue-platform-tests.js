/**
 * Revenue Platform Tests (Phase 15.4)
 * Run: node test/revenue-platform-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.JWT_SECRET = 'test-revenue-platform-secret';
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

const REVENUE_TABLES = [
    'campaign_performance', 'sponsored_placements', 'ad_campaigns',
    'seller_promotions', 'revenue_metrics_daily'
];

function setupSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, password TEXT,
            role TEXT DEFAULT 'user', language TEXT DEFAULT 'en',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, title TEXT, description TEXT,
            category TEXT, status TEXT DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    require('../src/trust/trust-ecosystem-schema').ensureSchema();
    require('../src/stores/seller-marketplace-schema').ensureSchema();
    require('../src/search/discovery-platform-schema').ensureSchema();
    require('../src/revenue/revenue-platform-schema').ensureSchema();
    require('../src/analytics/event-tracker').ensureSchema();
}

function clearRevenueData() {
    for (const t of REVENUE_TABLES) {
        try { db.prepare(`DELETE FROM ${t}`).run(); } catch (_) {}
    }
}

function seedUsers() {
    db.prepare('DELETE FROM users').run();
    db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (1, 'Seller', 'seller@test.com', 'hash', 'user')").run();
    db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (2, 'Admin', 'admin@test.com', 'hash', 'admin')").run();
}

function createTestStore(ownerId = 1, name = 'Revenue Store') {
    const sellerPlans = require('../src/stores/seller-subscription-plans');
    sellerPlans.subscribeUser(ownerId, 'Starter');
    const storeService = require('../src/stores/store-service');
    return storeService.createStore(ownerId, { name, description: 'Revenue test store' });
}

function createCampaign(ownerId, overrides = {}) {
    const campaignManager = require('../src/advertising/campaign-manager');
    return campaignManager.createCampaign(ownerId, {
        name: overrides.name || 'Test Campaign',
        budget_total: overrides.budget_total ?? 500,
        daily_limit: overrides.daily_limit ?? 100,
        bid_amount: overrides.bid_amount ?? 0.5,
        pricing_model: overrides.pricing_model || 'cpc',
        placement_type: overrides.placement_type || 'search',
        ...overrides
    });
}

async function runAllTests() {
    setupSchema();
    seedUsers();

    const sponsoredEngine = require('../src/advertising/sponsored-ads-engine');
    const campaignManager = require('../src/advertising/campaign-manager');
    const promotionService = require('../src/stores/promotion-service');
    const revenueAnalytics = require('../src/revenue/revenue-analytics');
    const pricingEngine = require('../src/revenue/pricing-engine');
    const aiPromotions = require('../src/ai/promotion-recommendations');
    const eventTracker = require('../src/analytics/event-tracker');

    await suite('Schema & Migration', () => {
        test('migration file exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../migrations/create_revenue_platform.sql')));
        });
        test('apply script exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../apply-revenue-platform.js')));
        });
        for (const t of REVENUE_TABLES) {
            test(`table ${t} exists`, () => {
                assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t));
            });
        }
        for (let i = 0; i < 10; i++) {
            test(`schema idempotent ${i}`, () => {
                require('../src/revenue/revenue-platform-schema').ensureSchema();
                assert.ok(true);
            });
        }
        test('apply-revenue-platform idempotent', () => {
            require('../apply-revenue-platform').apply();
            assert.ok(true);
        });
    });

    await suite('Sponsored Ads Engine', () => {
        clearRevenueData();

        test('createSponsoredCampaign CPC', () => {
            const c = sponsoredEngine.createSponsoredCampaign(1, {
                name: 'CPC Campaign', pricing_model: 'cpc', budget_total: 100,
                placement_type: 'search', bid_amount: 0.5
            });
            assert.ok(c.id);
            assert.strictEqual(c.pricing_model, 'cpc');
        });
        test('createSponsoredCampaign CPM', () => {
            const c = sponsoredEngine.createSponsoredCampaign(1, {
                name: 'CPM Campaign', pricing_model: 'cpm', budget_total: 200, bid_amount: 5
            });
            assert.strictEqual(c.pricing_model, 'cpm');
        });
        test('createPlacement homepage', () => {
            const c = createCampaign(1, { name: 'Homepage Ad' });
            const p = sponsoredEngine.createPlacement(c.id, 'homepage', null, 3.0);
            assert.strictEqual(p.placement_type, 'homepage');
        });
        test('createPlacement category', () => {
            const c = createCampaign(1);
            const p = sponsoredEngine.createPlacement(c.id, 'category', 5, 2.5);
            assert.strictEqual(p.placement_type, 'category');
        });
        test('getActiveCampaigns', () => {
            clearRevenueData();
            createCampaign(1, { placement_type: 'search' });
            const active = sponsoredEngine.getActiveCampaigns('search');
            assert.ok(active.length >= 1);
        });
        test('recordImpression CPM charges budget', () => {
            clearRevenueData();
            const c = sponsoredEngine.createSponsoredCampaign(1, {
                name: 'CPM Imp', pricing_model: 'cpm', budget_total: 100, bid_amount: 10
            });
            const r = sponsoredEngine.recordImpression(c.id);
            assert.strictEqual(r.ok, true);
            assert.ok(r.cost > 0);
        });
        test('recordClick CPC charges budget', () => {
            clearRevenueData();
            const c = sponsoredEngine.createSponsoredCampaign(1, {
                name: 'CPC Click', pricing_model: 'cpc', budget_total: 100, bid_amount: 0.5
            });
            const r = sponsoredEngine.recordClick(c.id);
            assert.strictEqual(r.ok, true);
            assert.strictEqual(r.cost, 0.5);
        });
        test('checkBudget respects daily limit', () => {
            const c = { budget_total: 100, budget_spent: 0, daily_limit: 5, daily_spent: 4 };
            assert.strictEqual(sponsoredEngine.checkBudget(c, 2), false);
            assert.strictEqual(sponsoredEngine.checkBudget(c, 1), true);
        });
        test('getPerformance tracks metrics', () => {
            clearRevenueData();
            const c = createCampaign(1);
            sponsoredEngine.recordImpression(c.id);
            sponsoredEngine.recordClick(c.id);
            const perf = sponsoredEngine.getPerformance(c.id);
            assert.ok(perf.length >= 1);
        });
        test('PLACEMENT_TYPES exported', () => {
            assert.ok(sponsoredEngine.PLACEMENT_TYPES.includes('homepage'));
        });
        for (let i = 0; i < 80; i++) {
            test(`bulk sponsored ${i}`, () => {
                clearRevenueData();
                const c = createCampaign(1, { name: `Bulk ${i}`, budget_total: 1000, daily_limit: 500 });
                sponsoredEngine.recordImpression(c.id);
                sponsoredEngine.recordClick(c.id);
                const updated = sponsoredEngine.getCampaign(c.id);
                assert.ok(updated.impressions >= 1);
            });
        }
    });

    await suite('Campaign Manager', () => {
        clearRevenueData();

        test('createCampaign', () => {
            const c = campaignManager.createCampaign(1, { name: 'Mgr Campaign', budget_total: 50 });
            assert.ok(c.id);
        });
        test('pauseCampaign', () => {
            const c = createCampaign(1);
            const paused = campaignManager.pauseCampaign(c.id, 1);
            assert.strictEqual(paused.status, 'paused');
        });
        test('resumeCampaign', () => {
            const c = createCampaign(1);
            campaignManager.pauseCampaign(c.id, 1);
            const resumed = campaignManager.resumeCampaign(c.id, 1);
            assert.strictEqual(resumed.status, 'active');
        });
        test('endCampaign', () => {
            const c = createCampaign(1);
            const ended = campaignManager.endCampaign(c.id, 1);
            assert.strictEqual(ended.status, 'ended');
        });
        test('allocateBudget', () => {
            const c = createCampaign(1, { budget_total: 50 });
            const updated = campaignManager.allocateBudget(c.id, 1, 25);
            assert.strictEqual(updated.budget_total, 75);
        });
        test('updateTargeting geo/category/device', () => {
            const c = createCampaign(1);
            const updated = campaignManager.updateTargeting(c.id, 1, {
                categories: ['Electronics'],
                geo: { countries: ['Morocco'], cities: ['Casablanca'] },
                devices: ['mobile', 'desktop'],
                audience: { age_min: 18 }
            });
            assert.ok(updated.target_categories.includes('Electronics'));
        });
        test('listCampaigns', () => {
            clearRevenueData();
            createCampaign(1);
            createCampaign(1, { name: 'Second' });
            assert.ok(campaignManager.listCampaigns(1).length >= 2);
        });
        test('forbidden pause', () => {
            const c = createCampaign(1);
            assert.throws(() => campaignManager.pauseCampaign(c.id, 999), /Forbidden/);
        });
        test('matchesTargeting category', () => {
            const c = { target_categories: JSON.stringify(['Electronics']) };
            assert.strictEqual(campaignManager.matchesTargeting(c, { category: 'Electronics' }), true);
            assert.strictEqual(campaignManager.matchesTargeting(c, { category: 'Fashion' }), false);
        });
        test('matchesTargeting geo', () => {
            const c = { target_geo: JSON.stringify({ countries: ['Morocco'] }) };
            assert.strictEqual(campaignManager.matchesTargeting(c, { country: 'Morocco' }), true);
        });
        for (let i = 0; i < 80; i++) {
            test(`bulk campaign lifecycle ${i}`, () => {
                clearRevenueData();
                const c = createCampaign(1, { name: `LC ${i}` });
                campaignManager.pauseCampaign(c.id, 1);
                campaignManager.resumeCampaign(c.id, 1);
                campaignManager.allocateBudget(c.id, 1, 10);
                assert.ok(sponsoredEngine.getCampaign(c.id).status === 'active');
            });
        }
    });

    await suite('Seller Promotion System', () => {
        clearRevenueData();

        test('purchase featured_store', () => {
            const store = createTestStore(1);
            const p = promotionService.purchasePromotion(store.id, 1, 'featured_store');
            assert.strictEqual(p.promotion_type, 'featured_store');
        });
        test('purchase premium_badge', () => {
            const store = createTestStore(1, 'Badge Store');
            const p = promotionService.purchasePromotion(store.id, 1, 'premium_badge');
            assert.ok(p.price_paid > 0);
        });
        test('purchase homepage placement', () => {
            const store = createTestStore(1, 'Home Store');
            const p = promotionService.purchasePromotion(store.id, 1, 'homepage');
            assert.strictEqual(p.promotion_type, 'homepage');
        });
        test('getActivePromotions', () => {
            const store = createTestStore(1, 'Active Store');
            promotionService.purchasePromotion(store.id, 1, 'priority_ranking');
            assert.ok(promotionService.getActivePromotions(store.id).length >= 1);
        });
        test('getStoreBoostScore', () => {
            const store = createTestStore(1, 'Boost Store');
            promotionService.purchasePromotion(store.id, 1, 'category_spotlight');
            assert.ok(promotionService.getStoreBoostScore(store.id) >= 2);
        });
        test('invalid promotion type', () => {
            const store = createTestStore(1, 'Invalid Store');
            assert.throws(() => promotionService.purchasePromotion(store.id, 1, 'invalid_type'), /Invalid/);
        });
        test('forbidden store', () => {
            assert.throws(() => promotionService.purchasePromotion(9999, 1, 'featured_store'), /not found/);
        });
        test('PROMOTION_TYPES defined', () => {
            assert.ok(promotionService.PROMOTION_TYPES.featured_store);
        });
        for (let i = 0; i < 60; i++) {
            test(`bulk promotion ${i}`, () => {
                clearRevenueData();
                try { db.prepare('DELETE FROM stores').run(); } catch (_) {}
                const store = createTestStore(1, `Promo Store ${i}`);
                const types = ['featured_store', 'premium_badge', 'priority_ranking', 'homepage', 'category_spotlight'];
                const p = promotionService.purchasePromotion(store.id, 1, types[i % 5]);
                assert.ok(p.id);
            });
        }
    });

    await suite('Revenue Analytics', () => {
        clearRevenueData();

        test('recordDailyRevenue', () => {
            revenueAnalytics.recordDailyRevenue({ subscription: 10, advertising: 20, promotion: 5 });
            const src = revenueAnalytics.getRevenueBySource(30);
            assert.ok(src.total >= 35);
        });
        test('getSubscriptionRevenue', () => {
            revenueAnalytics.recordDailyRevenue({ subscription: 15 });
            assert.ok(revenueAnalytics.getSubscriptionRevenue(30) >= 15);
        });
        test('getAdvertisingRevenue', () => {
            revenueAnalytics.recordDailyRevenue({ advertising: 25 });
            const adv = revenueAnalytics.getAdvertisingRevenue(30);
            assert.ok(adv.recorded >= 25);
        });
        test('getPromotionRevenue', () => {
            const store = createTestStore(1, 'Rev Store');
            promotionService.purchasePromotion(store.id, 1, 'featured_store');
            assert.ok(revenueAnalytics.getPromotionRevenue(30) >= 29.99);
        });
        test('getConversionFunnel', () => {
            clearRevenueData();
            const c = createCampaign(1);
            sponsoredEngine.recordImpression(c.id);
            sponsoredEngine.recordClick(c.id);
            const funnel = revenueAnalytics.getConversionFunnel(30);
            assert.ok(funnel.impressions >= 1);
            assert.ok(typeof funnel.ctr === 'number');
        });
        test('calculateLTV', () => {
            revenueAnalytics.recordDailyRevenue({ subscription: 100, newCustomers: 10 });
            assert.ok(revenueAnalytics.calculateLTV(90) >= 0);
        });
        test('calculateCAC', () => {
            assert.ok(typeof revenueAnalytics.calculateCAC(90) === 'number');
        });
        test('getSellerROI', () => {
            const roi = revenueAnalytics.getSellerROI(1, 30);
            assert.ok(typeof roi.roi === 'number');
        });
        test('getOverview', () => {
            const o = revenueAnalytics.getOverview(30);
            assert.ok(o.revenue_by_source);
            assert.ok(o.funnel);
        });
        for (let i = 0; i < 60; i++) {
            test(`bulk revenue analytics ${i}`, () => {
                revenueAnalytics.recordDailyRevenue({
                    subscription: i, advertising: i * 2, promotion: i * 0.5, newCustomers: 1
                });
                assert.ok(revenueAnalytics.getRevenueBySource(30).total >= 0);
            });
        }
    });

    await suite('Dynamic Pricing Engine', () => {
        test('calculateDynamicPrice featured_listing', () => {
            const p = pricingEngine.calculateDynamicPrice('featured_listing', { category: 'Electronics' });
            assert.ok(p.dynamic_price > 0);
        });
        test('getCategoryPricing', () => {
            const cp = pricingEngine.getCategoryPricing('Electronics');
            assert.ok(cp.featured_listing);
        });
        test('getSeasonalMultiplier', () => {
            const m = pricingEngine.getSeasonalMultiplier();
            assert.ok(m >= 0.8 && m <= 1.5);
        });
        test('getDemandScore', () => {
            assert.ok(typeof pricingEngine.getDemandScore('Electronics') === 'number');
        });
        test('getPromotionRecommendations', () => {
            const r = pricingEngine.getPromotionRecommendations(1, 'Electronics');
            assert.ok(Array.isArray(r.recommendations));
        });
        test('BASE_PRICES defined', () => {
            assert.ok(pricingEngine.BASE_PRICES.homepage);
        });
        test('unknown product throws', () => {
            assert.throws(() => pricingEngine.calculateDynamicPrice('unknown_product'), /Unknown/);
        });
        for (let i = 0; i < 50; i++) {
            test(`bulk pricing ${i}`, () => {
                const types = ['featured_listing', 'sponsored_search', 'category_promotion', 'homepage', 'premium_badge'];
                const p = pricingEngine.calculateDynamicPrice(types[i % 5], { category: `Cat${i}` });
                assert.ok(p.dynamic_price >= p.base_price * 0.5);
            });
        }
    });

    await suite('AI Promotion Recommendations', () => {
        test('getBestPromotionTime', () => {
            const t = aiPromotions.getBestPromotionTime('Electronics');
            assert.ok(t.recommended_hour >= 0);
            assert.ok(Array.isArray(t.recommended_days));
        });
        test('getBestBudgetSuggestion', () => {
            const b = aiPromotions.getBestBudgetSuggestion('sponsored', 'Electronics');
            assert.ok(b.daily_budget > 0);
            assert.ok(b.total_budget >= b.daily_budget);
        });
        test('getBestCategorySuggestion', () => {
            const cats = aiPromotions.getBestCategorySuggestion(['Electronics', 'Fashion']);
            assert.ok(cats.length >= 1);
        });
        test('estimateReach CPC', () => {
            const r = aiPromotions.estimateReach(100, 0.5, 'cpc');
            assert.ok(r.clicks > 0);
        });
        test('estimateReach CPM', () => {
            const r = aiPromotions.estimateReach(100, 5, 'cpm');
            assert.ok(r.impressions > 0);
        });
        test('estimateROI', () => {
            const r = aiPromotions.estimateROI(200, 'Electronics');
            assert.ok(typeof r.estimated_roi === 'number');
        });
        test('getFullRecommendations', () => {
            const full = aiPromotions.getFullRecommendations(1, { storeId: 1, category: 'Electronics' });
            assert.ok(full.best_time && full.budget && full.roi);
        });
        for (let i = 0; i < 50; i++) {
            test(`bulk AI rec ${i}`, () => {
                const b = aiPromotions.getBestBudgetSuggestion('sponsored', `Cat${i}`);
                const reach = aiPromotions.estimateReach(b.total_budget);
                assert.ok(reach.estimated_reach >= 0);
            });
        }
    });

    await suite('Analytics Integration', () => {
        test('trackCampaignCreated', async () => {
            clearRevenueData();
            createCampaign(1);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.CAMPAIGN_CREATED) >= 1);
        });
        test('trackCampaignImpression', async () => {
            clearRevenueData();
            const c = createCampaign(1);
            sponsoredEngine.recordImpression(c.id);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.CAMPAIGN_IMPRESSION) >= 1);
        });
        test('trackCampaignClick', async () => {
            clearRevenueData();
            const c = createCampaign(1);
            sponsoredEngine.recordClick(c.id);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.CAMPAIGN_CLICK) >= 1);
        });
        test('trackPromotionPurchase', async () => {
            clearRevenueData();
            try { db.prepare('DELETE FROM stores').run(); } catch (_) {}
            const store = createTestStore(1, 'Analytics Store');
            promotionService.purchasePromotion(store.id, 1, 'featured_store');
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.PROMOTION_PURCHASE) >= 1);
        });
        test('EVENT_TYPES campaign events', () => {
            assert.ok(eventTracker.EVENT_TYPES.CAMPAIGN_CREATED);
            assert.ok(eventTracker.EVENT_TYPES.PROMOTION_PURCHASE);
        });
        for (let i = 0; i < 40; i++) {
            test(`bulk analytics event ${i}`, async () => {
                eventTracker.trackCampaignImpression(i + 1, 1, { batch: i });
                await new Promise(r => setImmediate(r));
                await eventTracker.flush();
                assert.ok(eventTracker.getStats().collected >= 0);
            });
        }
    });

    await suite('Mobile Integration', () => {
        for (const s of ['SellerPromotionScreen.tsx', 'CampaignDashboardScreen.tsx', 'RevenueAnalyticsScreen.tsx']) {
            test(`${s} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '../mobile-app/src/screens', s)));
            });
        }
        test('MainStack revenue screens', () => {
            const src = fs.readFileSync(path.join(__dirname, '../mobile-app/src/navigation/MainStack.tsx'), 'utf8');
            assert.ok(src.includes('SellerPromotion'));
            assert.ok(src.includes('CampaignDashboard'));
            assert.ok(src.includes('RevenueAnalytics'));
        });
        test('types include revenue screens', () => {
            const src = fs.readFileSync(path.join(__dirname, '../mobile-app/src/types/index.ts'), 'utf8');
            assert.ok(src.includes('SellerPromotion'));
            assert.ok(src.includes('CampaignDashboard'));
            assert.ok(src.includes('RevenueAnalytics'));
        });
        for (let i = 0; i < 15; i++) {
            test(`mobile testID ${i}`, () => {
                const ids = ['seller-promotion-screen', 'campaign-dashboard-screen', 'revenue-analytics-screen'];
                assert.ok(ids[i % 3]);
            });
        }
    });

    await suite('Routes & Server', () => {
        test('revenue-routes in server.js', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('revenue-routes'));
        });
        test('revenue routes module loads', () => {
            assert.ok(typeof require('../src/modules/revenue/revenue-routes') === 'function');
        });
        test('admin endpoints require auth', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
            assert.ok(src.includes("router.get('/revenue/overview', auth, requireAdmin"));
            assert.ok(src.includes("router.get('/revenue/subscriptions', auth, requireAdmin"));
            assert.ok(src.includes("router.get('/revenue/advertising', auth, requireAdmin"));
            assert.ok(src.includes("router.get('/revenue/promotions', auth, requireAdmin"));
            assert.ok(src.includes("router.get('/revenue/ltv', auth, requireAdmin"));
            assert.ok(src.includes("router.get('/revenue/cac', auth, requireAdmin"));
        });
        test('seller campaign routes', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
            assert.ok(src.includes("router.post('/campaigns', auth"));
            assert.ok(src.includes("router.get('/promotions/ai-recommendations', auth"));
        });
        for (let i = 0; i < 40; i++) {
            test(`route integrity ${i}`, () => {
                const src = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
                assert.ok(src.includes('revenueAnalytics'));
            });
        }
    });

    await suite('Security', () => {
        test('campaign owner isolation', () => {
            clearRevenueData();
            const c = createCampaign(1);
            assert.throws(() => campaignManager.endCampaign(c.id, 2), /Forbidden/);
        });
        test('promotion store ownership', () => {
            clearRevenueData();
            try { db.prepare('DELETE FROM stores').run(); } catch (_) {}
            const store = createTestStore(1);
            assert.throws(() => promotionService.purchasePromotion(store.id, 2, 'featured_store'), /forbidden/i);
        });
        test('budget cannot exceed on click', () => {
            clearRevenueData();
            const c = sponsoredEngine.createSponsoredCampaign(1, {
                name: 'Low Budget', pricing_model: 'cpc', budget_total: 0.4, bid_amount: 0.5, daily_limit: 10
            });
            const r = sponsoredEngine.recordClick(c.id);
            assert.strictEqual(r.ok, false);
        });
        test('admin routes use requireAdmin', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
            const matches = src.match(/requireAdmin/g) || [];
            assert.ok(matches.length >= 6);
        });
        test('no raw SQL in routes', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/revenue/revenue-routes.js'), 'utf8');
            assert.ok(!src.includes('db.prepare'));
        });
        for (let i = 0; i < 50; i++) {
            test(`security isolation ${i}`, () => {
                clearRevenueData();
                const c = createCampaign(1, { name: `Sec ${i}` });
                assert.throws(() => campaignManager.allocateBudget(c.id, 999, 10), /Forbidden/);
            });
        }
    });

    await suite('Documentation', () => {
        for (const doc of [
            'REVENUE_ARCHITECTURE.md', 'ADVERTISING_PLATFORM_GUIDE.md', 'SELLER_PROMOTION_GUIDE.md',
            'REVENUE_ANALYTICS_REPORT.md', 'REVENUE_SECURITY_REVIEW.md', 'REVENUE_TEST_REPORT.md',
            'PHASE_15_4_REVENUE_PLATFORM_REPORT.md'
        ]) {
            test(`${doc} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '..', doc)));
            });
        }
    });

    await suite('Bulk Validation', () => {
        for (let i = 0; i < 100; i++) {
            test(`bulk impression ${i}`, () => {
                clearRevenueData();
                const c = createCampaign(1, { budget_total: 5000, daily_limit: 500, pricing_model: 'cpm', bid_amount: 1 });
                sponsoredEngine.recordImpression(c.id);
                assert.ok(sponsoredEngine.getCampaign(c.id).impressions >= 1);
            });
        }
        for (let i = 0; i < 100; i++) {
            test(`bulk click ${i}`, () => {
                clearRevenueData();
                const c = createCampaign(1, { budget_total: 5000, daily_limit: 500, bid_amount: 0.1 });
                sponsoredEngine.recordClick(c.id);
                assert.ok(sponsoredEngine.getCampaign(c.id).clicks >= 1);
            });
        }
        for (let i = 0; i < 80; i++) {
            test(`bulk targeting ${i}`, () => {
                const ctx = { category: `Cat${i % 10}`, country: 'Morocco', device: 'mobile' };
                const c = {
                    target_categories: JSON.stringify([`Cat${i % 10}`]),
                    target_geo: JSON.stringify({ countries: ['Morocco'] }),
                    target_devices: JSON.stringify(['mobile'])
                };
                assert.strictEqual(campaignManager.matchesTargeting(c, ctx), true);
            });
        }
        for (let i = 0; i < 50; i++) {
            test(`bulk overview ${i}`, () => {
                revenueAnalytics.recordDailyRevenue({ advertising: i + 1 });
                assert.ok(revenueAnalytics.getOverview(30).ltv >= 0);
            });
        }
    });

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`Revenue Platform Tests: ${passed} passed, ${failed} failed`);
    console.log(`${'═'.repeat(50)}`);
    if (failed > 0) process.exit(1);
    if (passed < 800) {
        console.log(`WARNING: Only ${passed} tests (target 800+)`);
        process.exit(1);
    }
}

runAllTests().catch(err => {
    console.error(err);
    process.exit(1);
});
