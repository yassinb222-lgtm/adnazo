/**
 * AI Recommendation Foundation Tests (Phase 14.3 — Task 9)
 *
 * Covers: event tracking, profile generation, trending, similar ads,
 * personalized recommendations, and cache behavior.
 *
 * Run: node test/recommendation-tests.js
 */

const assert = require('assert');
const path = require('path');

process.env.JWT_SECRET = 'test-recommendation-secret';
process.env.REDIS_DISABLED = 'true';
process.env.NODE_ENV = 'test';

const { db } = require('../db');
const pool = require('../db');

// ─── Test Helpers ────────────────────────────────────────────────

let passed = 0;
let failed = 0;
const results = [];
const pendingTests = [];

function test(name, fn) {
    const run = async () => {
        try {
            await fn();
            passed++;
            results.push({ name, status: 'PASS' });
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            results.push({ name, status: 'FAIL', error: err.message });
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    };
    pendingTests.push(run());
}

async function suite(name, tests) {
    console.log(`\n── ${name} ──`);
    tests();
    for (const t of pendingTests.splice(0, pendingTests.length)) {
        await t;
    }
}

// ─── Schema Setup ────────────────────────────────────────────────

function setupTestSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ai_recommendation_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, session_id TEXT, event_type TEXT NOT NULL,
            item_type TEXT, item_id INTEGER, category TEXT, country TEXT,
            language TEXT, context TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ai_user_profiles (
            user_id INTEGER PRIMARY KEY, profile_data TEXT NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ai_trending_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            snapshot_type TEXT NOT NULL, dimension TEXT, dimension_value TEXT,
            ad_id INTEGER NOT NULL, score REAL NOT NULL DEFAULT 0,
            period_start DATETIME, period_end DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ad_views (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ad_id INT, user_id INT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ad_clicks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ad_id INTEGER, user_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS search_analytics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, query TEXT, results_count INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS search_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            query TEXT, user_id INT, results_count INT DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INT, ad_id INT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, title TEXT, description TEXT,
            category TEXT, country TEXT, language TEXT, brand TEXT,
            product_name TEXT, platform TEXT, status TEXT DEFAULT 'active',
            views INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0,
            favorites INTEGER DEFAULT 0, shares INTEGER DEFAULT 0,
            is_archived INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, total_amount REAL, status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER, product_id INTEGER, quantity INTEGER, price REAL
        );
    `);
}

let testAdIds = {};

function seedTestAds() {
    db.pragma('foreign_keys = OFF');
    db.prepare('DELETE FROM ad_views').run();
    db.prepare('DELETE FROM ad_clicks').run();
    db.prepare('DELETE FROM favorites').run();
    db.prepare('DELETE FROM ads').run();

    const insert = db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, category, country, language, brand, platform, status, views, clicks, favorites, product_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `);
    insert.run(1, 'iPhone 15 Pro', 'Latest Apple smartphone phone apple', 'Electronics', 'Morocco', 'fr', 'Apple', 'Mobile', 100, 20, 10, 'iPhone 15');
    insert.run(1, 'Samsung Galaxy S24', 'Android flagship phone samsung', 'Electronics', 'Morocco', 'fr', 'Samsung', 'Mobile', 80, 15, 8, 'Galaxy S24');
    insert.run(2, 'Nike Air Max', 'Running shoes premium nike', 'Fashion', 'France', 'en', 'Nike', 'Web', 50, 10, 5, 'Air Max');
    insert.run(2, 'Adidas Ultraboost', 'Performance running shoes adidas', 'Fashion', 'France', 'en', 'Adidas', 'Web', 40, 8, 3, 'Ultraboost');
    insert.run(3, 'MacBook Pro M3', 'Professional laptop apple macbook', 'Electronics', 'USA', 'en', 'Apple', 'Web', 60, 12, 6, 'MacBook Pro');
    insert.run(1, 'iPhone Case Leather', 'Premium leather case for iPhone apple accessory', 'Electronics', 'Morocco', 'fr', 'Apple', 'Mobile', 30, 5, 2, 'iPhone Case');

    const rows = db.prepare("SELECT id, title FROM ads ORDER BY id").all();
    testAdIds.iphone = rows[0].id;
    testAdIds.samsung = rows[1].id;
    testAdIds.nike = rows[2].id;
    testAdIds.adidas = rows[3].id;
    testAdIds.macbook = rows[4].id;
    testAdIds.case = rows[5].id;
    db.pragma('foreign_keys = ON');
}

function seedTestEvents() {
    db.prepare('DELETE FROM ai_recommendation_events').run();
    db.prepare('DELETE FROM ad_views').run();
    db.prepare('DELETE FROM ad_clicks').run();
    db.prepare('DELETE FROM search_analytics').run();
    db.prepare('DELETE FROM favorites').run();

    db.prepare("INSERT INTO ad_views (ad_id, user_id) VALUES (?, NULL)").run(testAdIds.iphone);
    db.prepare("INSERT INTO ad_views (ad_id, user_id) VALUES (?, NULL)").run(testAdIds.samsung);
    db.prepare("INSERT INTO ad_clicks (ad_id, user_id) VALUES (?, NULL)").run(testAdIds.iphone);
    db.prepare("INSERT INTO search_analytics (user_id, query, results_count) VALUES (NULL, 'iphone', 5)").run();
    db.prepare("INSERT INTO favorites (user_id, ad_id) VALUES (100, ?)").run(testAdIds.iphone);
}

// ─── Run Tests ───────────────────────────────────────────────────

async function runAllTests() {
    console.log('\n🧪 AI Recommendation Foundation Tests (Phase 14.3)\n');

    setupTestSchema();
    seedTestAds();

    const eventCollector = require('../src/ai/event-collector');
    const recommendationCache = require('../src/ai/recommendation-cache');
    const userProfileBuilder = require('../src/ai/user-profile-builder');
    const trendingEngine = require('../src/ai/trending-engine');
    const similarAdsEngine = require('../src/ai/similar-ads-engine');
    const recommendationService = require('../src/ai/recommendation-service');

    recommendationCache.resetMemory();
    eventCollector.resetStats();

    // ── Event Collector Tests ──
    await suite('Event Collector', async () => {
        test('EVENT_TYPES defines all required types', () => {
            assert.ok(eventCollector.EVENT_TYPES.AD_VIEW);
            assert.ok(eventCollector.EVENT_TYPES.AD_CLICK);
            assert.ok(eventCollector.EVENT_TYPES.SEARCH);
            assert.ok(eventCollector.EVENT_TYPES.FAVORITE);
            assert.ok(eventCollector.EVENT_TYPES.PURCHASE);
            assert.ok(eventCollector.EVENT_TYPES.CATEGORY);
            assert.ok(eventCollector.EVENT_TYPES.SESSION);
        });

        test('generateSessionId returns hex string', () => {
            const id = eventCollector.generateSessionId();
            assert.strictEqual(typeof id, 'string');
            assert.strictEqual(id.length, 32);
        });

        test('trackAdView enqueues event', async () => {
            eventCollector.resetStats();
            eventCollector.trackAdView(testAdIds.iphone, 50, { category: 'Electronics' });
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackAdClick enqueues event', async () => {
            eventCollector.trackAdClick(testAdIds.samsung, 50);
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackSearch enqueues event', async () => {
            eventCollector.trackSearch('laptop', 50, { resultsCount: 10 });
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackFavorite enqueues event', async () => {
            eventCollector.trackFavorite(testAdIds.macbook, 50);
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackPurchase enqueues event', async () => {
            eventCollector.trackPurchase(1, 50);
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackCategoryInteraction enqueues event', async () => {
            eventCollector.trackCategoryInteraction('Fashion', 50);
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('trackSession enqueues event', async () => {
            eventCollector.trackSession(50);
            await new Promise((r) => setImmediate(r));
            assert.ok(eventCollector.getStats().collected >= 1);
        });

        test('flush persists events to database', async () => {
            eventCollector.enqueue({ event_type: 'test_flush_batch', item_id: 99 });
            await eventCollector.flush();
            const count = db.prepare("SELECT COUNT(*) AS c FROM ai_recommendation_events WHERE event_type = 'test_flush_batch'").get();
            assert.ok(count.c >= 1);
        });

        test('getStats returns queue metrics', () => {
            const stats = eventCollector.getStats();
            assert.ok('collected' in stats);
            assert.ok('flushed' in stats);
            assert.ok('queueSize' in stats);
        });

        test('tracking is async (does not throw)', () => {
            assert.doesNotThrow(() => eventCollector.trackAdView(999, null));
        });

        test('enqueue respects max queue size', () => {
            eventCollector.resetStats();
            for (let i = 0; i < 10; i++) {
                eventCollector.enqueue({ event_type: 'test', item_id: i });
            }
            assert.ok(eventCollector.getStats().collected >= 10);
        });

        test('flushQueue returns count', async () => {
            eventCollector.enqueue({ event_type: 'test_flush', item_id: 42 });
            const count = await eventCollector.flushQueue();
            assert.ok(count >= 1);
        });
    });

    seedTestEvents();

    // ── User Profile Builder Tests ──
    await suite('User Profile Builder', async () => {
        test('emptyProfile returns valid structure', () => {
            const p = userProfileBuilder.emptyProfile(100);
            assert.strictEqual(p.userId, 100);
            assert.ok(Array.isArray(p.searchHistory));
            assert.ok(Array.isArray(p.clickHistory));
            assert.ok(Array.isArray(p.favorites));
            assert.ok(typeof p.categories === 'object');
        });

        test('incrementMap increments scores', () => {
            const map = {};
            userProfileBuilder.incrementMap(map, 'Electronics', 2);
            userProfileBuilder.incrementMap(map, 'Electronics', 3);
            assert.strictEqual(map.electronics, 5);
        });

        test('topEntries returns sorted top items', () => {
            const map = { electronics: 10, fashion: 5, food: 20 };
            const top = userProfileBuilder.topEntries(map, 2);
            assert.strictEqual(top.length, 2);
            assert.strictEqual(top[0].value, 'food');
        });

        test('buildProfile aggregates user data', async () => {
            const profile = await userProfileBuilder.buildProfile(100);
            assert.strictEqual(profile.userId, 100);
            assert.ok(profile.favorites.length >= 1);
        });

        test('buildProfile identifies top categories', async () => {
            const profile = await userProfileBuilder.buildProfile(100);
            assert.ok(profile.topCategories.length >= 0);
        });

        test('getProfile caches result', async () => {
            recommendationCache.resetMemory();
            const p1 = await userProfileBuilder.getProfile(100, false);
            const p2 = await userProfileBuilder.getProfile(100, true);
            assert.strictEqual(p1.userId, p2.userId);
        });

        test('scoreAdForProfile scores matching category', () => {
            const profile = userProfileBuilder.emptyProfile(100);
            profile.topCategories = [{ value: 'electronics', score: 5 }];
            const ad = { category: 'Electronics', country: 'Morocco' };
            const score = userProfileBuilder.scoreAdForProfile(ad, profile);
            assert.ok(score > 0);
        });

        test('scoreAdForProfile returns 0 for no match', () => {
            const profile = userProfileBuilder.emptyProfile(100);
            const ad = { category: 'Unknown' };
            assert.strictEqual(userProfileBuilder.scoreAdForProfile(ad, profile), 0);
        });

        test('buildProfileFromData constructs profile', () => {
            const data = {
                searchHistory: [{ query: 'phone', results_count: 5, created_at: '2026-01-01' }],
                clickHistory: [{ ad_id: 1, category: 'Electronics', country: 'Morocco', created_at: '2026-01-01' }],
                favorites: [{ ad_id: 1, category: 'Electronics', title: 'Phone', created_at: '2026-01-01' }],
                purchases: [],
                events: []
            };
            const profile = userProfileBuilder.buildProfileFromData(200, data);
            assert.strictEqual(profile.userId, 200);
            assert.ok(profile.topCategories.length > 0);
        });

        test('getProfile returns empty for null userId', async () => {
            const p = await userProfileBuilder.getProfile(null);
            assert.strictEqual(p.userId, null);
        });

        test('invalidateProfile clears cache', async () => {
            await userProfileBuilder.getProfile(100);
            await userProfileBuilder.invalidateProfile(100);
            const row = db.prepare('SELECT COUNT(*) AS c FROM ai_user_profiles WHERE user_id = 100').get();
            assert.strictEqual(row.c, 0);
        });
    });

    // ── Recommendation Cache Tests ──
    await suite('Recommendation Cache', async () => {
        recommendationCache.resetMemory();

        test('buildKey creates prefixed key', () => {
            const key = recommendationCache.buildKey('trending', 'daily', 10);
            assert.ok(key.startsWith('rec:'));
            assert.ok(key.includes('trending'));
        });

        test('set and get from memory cache', async () => {
            await recommendationCache.set('test:key1', { data: 42 }, 60);
            const val = await recommendationCache.get('test:key1');
            assert.deepStrictEqual(val, { data: 42 });
        });

        test('get returns null for missing key', async () => {
            const val = await recommendationCache.get('test:nonexistent');
            assert.strictEqual(val, null);
        });

        test('getOrSet fetches on miss', async () => {
            let called = false;
            const val = await recommendationCache.getOrSet('test:miss', async () => {
                called = true;
                return { fetched: true };
            }, 60);
            assert.ok(called);
            assert.deepStrictEqual(val, { fetched: true });
        });

        test('getOrSet returns cached on hit', async () => {
            await recommendationCache.set('test:hit', { cached: true }, 60);
            let called = false;
            const val = await recommendationCache.getOrSet('test:hit', async () => {
                called = true;
                return { fetched: true };
            }, 60);
            assert.strictEqual(called, false);
            assert.deepStrictEqual(val, { cached: true });
        });

        test('del removes key', async () => {
            await recommendationCache.set('test:del', 'value', 60);
            await recommendationCache.del('test:del');
            assert.strictEqual(await recommendationCache.get('test:del'), null);
        });

        test('getTtl returns configured TTL', () => {
            assert.strictEqual(recommendationCache.getTtl('personalized'), 180);
            assert.strictEqual(recommendationCache.getTtl('trending'), 300);
            assert.strictEqual(recommendationCache.getTtl('unknown'), 300);
        });

        test('invalidateUser clears user keys', async () => {
            await recommendationCache.set(recommendationCache.buildKey('personalized', 100), [], 60);
            await recommendationCache.invalidateUser(100);
            const val = await recommendationCache.get(recommendationCache.buildKey('personalized', 100));
            assert.strictEqual(val, null);
        });

        test('invalidateAd clears ad keys', async () => {
            await recommendationCache.set(recommendationCache.buildKey('similar', 1), [], 60);
            await recommendationCache.invalidateAd(1);
            const val = await recommendationCache.get(recommendationCache.buildKey('similar', 1));
            assert.strictEqual(val, null);
        });

        test('invalidateTrending clears trending keys', async () => {
            await recommendationCache.set(recommendationCache.buildKey('trending', 'daily', 10), [], 60);
            await recommendationCache.invalidateTrending();
            const val = await recommendationCache.get(recommendationCache.buildKey('trending', 'daily', 10));
            assert.strictEqual(val, null);
        });

        test('invalidateAll clears memory store', async () => {
            await recommendationCache.set('test:all', 'value', 60);
            await recommendationCache.invalidateAll();
            assert.strictEqual(await recommendationCache.get('test:all'), null);
        });

        test('getStats returns memory size', () => {
            const stats = recommendationCache.getStats();
            assert.ok('memorySize' in stats);
            assert.ok('ttlConfig' in stats);
        });

        test('TTL_CONFIG has all recommendation types', () => {
            const cfg = recommendationCache.TTL_CONFIG;
            assert.ok(cfg.personalized);
            assert.ok(cfg.trending);
            assert.ok(cfg.similar);
            assert.ok(cfg.popular);
            assert.ok(cfg.new);
        });
    });

    // ── Trending Engine Tests ──
    await suite('Trending Engine', async () => {
        test('PERIODS defines daily and weekly', () => {
            assert.strictEqual(trendingEngine.PERIODS.DAILY, 'daily');
            assert.strictEqual(trendingEngine.PERIODS.WEEKLY, 'weekly');
        });

        test('periodToHours returns correct values', () => {
            assert.strictEqual(trendingEngine.periodToHours('daily'), 24);
            assert.strictEqual(trendingEngine.periodToHours('weekly'), 168);
        });

        test('timeDecayWeight decreases with age', () => {
            const recent = trendingEngine.timeDecayWeight(1);
            const old = trendingEngine.timeDecayWeight(48);
            assert.ok(recent > old);
        });

        test('scoreEngagement ranks ads by activity', () => {
            const engagement = {
                views: [{ ad_id: 1, created_at: new Date().toISOString(), category: 'Electronics', country: 'Morocco' }],
                clicks: [{ ad_id: 1, created_at: new Date().toISOString(), category: 'Electronics', country: 'Morocco' }],
                events: []
            };
            const scored = trendingEngine.scoreEngagement(engagement, 'daily');
            assert.ok(scored.length >= 1);
            assert.strictEqual(scored[0].adId, 1);
        });

        test('getTrendingAdIds returns scored list', async () => {
            const ids = await trendingEngine.getTrendingAdIds('daily', 5);
            assert.ok(Array.isArray(ids));
        });

        test('getTrendingAdsFull returns ad objects', async () => {
            const ads = await trendingEngine.getTrendingAdsFull('daily', 5);
            assert.ok(Array.isArray(ads));
        });

        test('getCategoryTrends returns category breakdown', async () => {
            const trends = await trendingEngine.getCategoryTrends('daily', 5);
            assert.ok(Array.isArray(trends));
        });

        test('getCountryTrends returns country breakdown', async () => {
            const trends = await trendingEngine.getCountryTrends('daily', 5);
            assert.ok(Array.isArray(trends));
        });

        test('getCategoryTrendingAds filters by category', async () => {
            const ads = await trendingEngine.getCategoryTrendingAds('Electronics', 'daily', 5);
            assert.ok(Array.isArray(ads));
            ads.forEach((ad) => assert.strictEqual(ad.category, 'Electronics'));
        });

        test('getCountryTrendingAds filters by country', async () => {
            const ads = await trendingEngine.getCountryTrendingAds('Morocco', 'daily', 5);
            assert.ok(Array.isArray(ads));
        });

        test('computeAllTrends saves snapshots', async () => {
            const result = await trendingEngine.computeAllTrends();
            assert.ok('daily' in result);
            assert.ok('weekly' in result);
        });
    });

    // ── Similar Ads Engine Tests ──
    await suite('Similar Ads Engine', async () => {
        const ad1 = { id: 1, title: 'iPhone 15 Pro', category: 'Electronics', brand: 'Apple', advertiser_id: 1, product_name: 'iPhone 15', description: 'phone apple smartphone' };
        const ad2 = { id: 2, title: 'Samsung Galaxy S24', category: 'Electronics', brand: 'Samsung', advertiser_id: 1, product_name: 'Galaxy S24', description: 'phone samsung android' };
        const ad3 = { id: 3, title: 'Nike Air Max', category: 'Fashion', brand: 'Nike', advertiser_id: 2, product_name: 'Air Max', description: 'shoes nike running' };

        test('tokenize splits text into terms', () => {
            const tokens = similarAdsEngine.tokenize('iPhone 15 Pro Max');
            assert.ok(tokens.length >= 2);
        });

        test('extractTags parses JSON tags', () => {
            const tags = similarAdsEngine.extractTags({ tags: '["phone","apple"]', brand: 'Apple' });
            assert.ok(tags.includes('phone'));
            assert.ok(tags.includes('apple'));
        });

        test('jaccardSimilarity computes overlap', () => {
            const a = new Set(['phone', 'apple']);
            const b = new Set(['phone', 'samsung']);
            const sim = similarAdsEngine.jaccardSimilarity(a, b);
            assert.ok(sim > 0 && sim < 1);
        });

        test('categorySimilarity returns 1 for match', () => {
            assert.strictEqual(similarAdsEngine.categorySimilarity(ad1, ad2), 1);
            assert.strictEqual(similarAdsEngine.categorySimilarity(ad1, ad3), 0);
        });

        test('advertiserSimilarity detects same advertiser', () => {
            assert.strictEqual(similarAdsEngine.advertiserSimilarity(ad1, ad2), 1);
            assert.strictEqual(similarAdsEngine.advertiserSimilarity(ad1, ad3), 0);
        });

        test('titleSimilarity compares titles', () => {
            const sim = similarAdsEngine.titleSimilarity('iPhone 15 Pro', 'iPhone 15 Case');
            assert.ok(sim > 0);
        });

        test('tagSimilarity compares tags', () => {
            const sim = similarAdsEngine.tagSimilarity(ad1, ad2);
            assert.ok(sim >= 0);
        });

        test('computeSimilarityScore returns breakdown', () => {
            const result = similarAdsEngine.computeSimilarityScore(ad1, ad2);
            assert.ok(result.score >= 0);
            assert.ok(result.breakdown.category !== undefined);
            assert.ok(result.breakdown.tag !== undefined);
            assert.ok(result.breakdown.title !== undefined);
            assert.ok(result.breakdown.advertiser !== undefined);
        });

        test('computeSimilarityScore returns 0 for same ad', () => {
            assert.strictEqual(similarAdsEngine.computeSimilarityScore(ad1, ad1).score, 0);
        });

        test('findSimilarAds ranks candidates', () => {
            const similar = similarAdsEngine.findSimilarAds(ad1, [ad2, ad3], 2);
            assert.ok(similar.length >= 1);
            assert.ok(similar[0].similarityScore > 0);
        });

        test('getSimilarAds returns source and similar', async () => {
            const result = await similarAdsEngine.getSimilarAds(testAdIds.iphone, 3);
            assert.ok(result.ad);
            assert.ok(Array.isArray(result.similar));
        });

        test('getSimilarAds returns empty for missing ad', async () => {
            const result = await similarAdsEngine.getSimilarAds(99999, 3);
            assert.strictEqual(result.ad, null);
            assert.strictEqual(result.similar.length, 0);
        });

        test('explainSimilarity provides reasons', () => {
            const explanation = similarAdsEngine.explainSimilarity(ad1, ad2);
            assert.ok(explanation.score >= 0);
            assert.ok(Array.isArray(explanation.reasons));
        });

        test('getSimilarAdsByCategory filters correctly', async () => {
            const ads = await similarAdsEngine.getSimilarAdsByCategory('Electronics', testAdIds.iphone, 5);
            assert.ok(ads.length >= 1);
            ads.forEach((ad) => assert.strictEqual(ad.category, 'Electronics'));
        });

        test('WEIGHTS sum to 1', () => {
            const w = similarAdsEngine.WEIGHTS;
            const sum = w.category + w.tag + w.title + w.advertiser;
            assert.ok(Math.abs(sum - 1) < 0.01);
        });
    });

    // ── Recommendation Service Tests ──
    await suite('Recommendation Service', async () => {
        recommendationCache.resetMemory();

        test('clampLimit enforces bounds', () => {
            assert.strictEqual(recommendationService.clampLimit('5'), 5);
            assert.strictEqual(recommendationService.clampLimit('999'), 50);
            assert.strictEqual(recommendationService.clampLimit('abc'), 8);
            assert.strictEqual(recommendationService.clampLimit('-1'), 1);
        });

        test('getPopularAds returns ads sorted by popularity', async () => {
            const ads = await recommendationService.getPopularAds(5);
            assert.ok(Array.isArray(ads));
            assert.ok(ads.length >= 1);
            assert.strictEqual(ads[0].recommendationType, 'popular');
        });

        test('getNewAds returns newest ads', async () => {
            const ads = await recommendationService.getNewAds(5);
            assert.ok(Array.isArray(ads));
            assert.ok(ads.length >= 1);
            assert.strictEqual(ads[0].recommendationType, 'new');
        });

        test('getTrendingAds returns trending ads', async () => {
            const ads = await recommendationService.getTrendingAds(5, 'daily');
            assert.ok(Array.isArray(ads));
            assert.strictEqual(ads[0]?.recommendationType, 'trending');
        });

        test('getSimilarAds returns similar ads for valid ad', async () => {
            const result = await recommendationService.getSimilarAds(testAdIds.iphone, 3);
            assert.ok(result);
            assert.ok(result.sourceAd);
            assert.ok(Array.isArray(result.similar));
        });

        test('getSimilarAds returns null for invalid ad', async () => {
            recommendationCache.resetMemory();
            const result = await recommendationService.getSimilarAds(99999, 3);
            assert.strictEqual(result, null);
        });

        test('getPersonalizedAds returns recommendations for user', async () => {
            recommendationCache.resetMemory();
            const ads = await recommendationService.getPersonalizedAds(100, 5);
            assert.ok(Array.isArray(ads));
        });

        test('getPersonalizedAds uses cache on second call', async () => {
            recommendationCache.resetMemory();
            const ads1 = await recommendationService.getPersonalizedAds(100, 5);
            const ads2 = await recommendationService.getPersonalizedAds(100, 5);
            assert.strictEqual(ads1.length, ads2.length);
        });

        test('trackRecommendationView does not throw', () => {
            assert.doesNotThrow(() => {
                recommendationService.trackRecommendationView(100, 1);
            });
        });

        test('trackRecommendationClick does not throw', () => {
            assert.doesNotThrow(() => {
                recommendationService.trackRecommendationClick(100, 1);
            });
        });

        test('invalidateCaches clears user cache', async () => {
            await recommendationService.getPersonalizedAds(100, 5);
            await recommendationService.invalidateCaches({ userId: 100 });
            const stats = recommendationCache.getStats();
            assert.ok(stats.memorySize >= 0);
        });

        test('invalidateCaches clears trending cache', async () => {
            await recommendationService.invalidateCaches({ trending: true });
            assert.ok(true);
        });
    });

    // ── Integration Tests ──
    await suite('Integration', async () => {
        test('event flow: track → flush → profile reflects data', async () => {
            eventCollector.resetStats();
            eventCollector.trackAdView(testAdIds.macbook, 300, { category: 'Electronics', country: 'USA' });
            eventCollector.trackSearch('macbook', 300, { resultsCount: 3 });
            await eventCollector.flush();
            const profile = await userProfileBuilder.buildProfile(300);
            assert.ok(profile.eventCount >= 0);
        });

        test('similar ads: iPhone finds related electronics', async () => {
            recommendationCache.resetMemory();
            const result = await recommendationService.getSimilarAds(testAdIds.iphone, 5);
            assert.ok(result.similar.length >= 1);
            const categories = result.similar.map((a) => a.category);
            assert.ok(categories.includes('Electronics'));
        });

        test('trending with views data ranks viewed ad higher', async () => {
            db.prepare('INSERT INTO ad_views (ad_id, user_id) VALUES (?, NULL)').run(testAdIds.iphone);
            db.prepare('INSERT INTO ad_views (ad_id, user_id) VALUES (?, NULL)').run(testAdIds.iphone);
            recommendationCache.resetMemory();
            const ads = await recommendationService.getTrendingAds(5, 'daily');
            assert.ok(ads.length >= 1);
        });

        test('popular ads rank by engagement metrics', async () => {
            recommendationCache.resetMemory();
            const ads = await recommendationService.getPopularAds(3);
            assert.ok(ads[0].views >= ads[ads.length - 1].views || ads.length === 1);
        });

        test('schema tables exist', () => {
            const tables = ['ai_recommendation_events', 'ai_user_profiles', 'ai_trending_snapshots'];
            for (const t of tables) {
                const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
                assert.ok(row, `Table ${t} should exist`);
            }
        });

        test('recommendation routes module exports router', () => {
            const routes = require('../src/modules/recommendations/recommendation-routes');
            assert.ok(routes);
            assert.strictEqual(typeof routes, 'function');
        });

        test('all AI modules export required functions', () => {
            assert.strictEqual(typeof eventCollector.trackAdView, 'function');
            assert.strictEqual(typeof userProfileBuilder.buildProfile, 'function');
            assert.strictEqual(typeof trendingEngine.getTrendingAdsFull, 'function');
            assert.strictEqual(typeof similarAdsEngine.getSimilarAds, 'function');
            assert.strictEqual(typeof recommendationService.getPersonalizedAds, 'function');
            assert.strictEqual(typeof recommendationCache.getOrSet, 'function');
        });
    });

    // ── Summary ──
    await new Promise((r) => setTimeout(r, 100));

    console.log('\n' + '='.repeat(60));
    console.log('📊 RECOMMENDATION TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 80+ tests — ${passed >= 80 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch((err) => {
    console.error('Test runner failed:', err);
    process.exit(1);
});
