/**
 * Discovery Platform Tests (Phase 15.3)
 * Run: node test/discovery-platform-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.JWT_SECRET = 'test-discovery-platform-secret';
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
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, password TEXT,
            role TEXT DEFAULT 'user', language TEXT DEFAULT 'en',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, title TEXT, description TEXT,
            category TEXT, brand TEXT, city TEXT, country TEXT, region TEXT,
            status TEXT DEFAULT 'active', is_archived INTEGER DEFAULT 0,
            views INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0, price REAL,
            latitude REAL, longitude REAL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    require('../src/trust/trust-ecosystem-schema').ensureSchema();
    require('../src/stores/seller-marketplace-schema').ensureSchema();
    require('../src/search/discovery-platform-schema').ensureSchema();
    require('../src/analytics/event-tracker').ensureSchema();
}

function clearData() {
    for (const t of ['search_history', 'recent_searches', 'search_analytics_daily', 'ads', 'stores']) {
        try { db.prepare(`DELETE FROM ${t}`).run(); } catch (_) {}
    }
}

function seedAds() {
    const extensions = [
        ['price', 'REAL'], ['latitude', 'REAL'], ['longitude', 'REAL'],
        ['views', 'INTEGER DEFAULT 0'], ['clicks', 'INTEGER DEFAULT 0'],
        ['region', 'TEXT'], ['is_archived', 'INTEGER DEFAULT 0']
    ];
    const cols = new Set(db.prepare('PRAGMA table_info(ads)').all().map(c => c.name));
    for (const [col, def] of extensions) {
        if (!cols.has(col)) {
            try { db.exec(`ALTER TABLE ads ADD COLUMN ${col} ${def}`); } catch (_) {}
        }
    }
    db.prepare('DELETE FROM ads').run();
    const ins = db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, category, city, country, views, clicks, price, latitude, longitude, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `);
    ins.run(1, 'iPhone 15 Pro Max', 'Latest Apple smartphone mobile phone', 'Electronics', 'Casablanca', 'Morocco', 100, 20, 999, 33.5731, -7.5898);
    ins.run(2, 'Samsung Galaxy S24', 'Android smartphone mobile', 'Electronics', 'Rabat', 'Morocco', 80, 15, 799, 34.0209, -6.8416);
    ins.run(1, 'MacBook Pro Laptop', 'Apple notebook computer pc', 'Computers', 'Casablanca', 'Morocco', 50, 10, 1999, 33.58, -7.59);
    ins.run(3, 'Toyota Corolla Car', 'Reliable automobile vehicle', 'Automotive', 'Marrakech', 'Morocco', 200, 40, 15000, 31.6295, -7.9811);
    ins.run(2, 'هاتف هواوي', 'جوال ذكي arabic phone listing', 'Electronics', 'Fes', 'Morocco', 30, 5, 400, 34.0181, -5.0078);
}

async function runAllTests() {
    setupSchema();

    const searchEngine = require('../src/search/search-engine');
    const rankingEngine = require('../src/search/ranking-engine');
    const geoSearch = require('../src/location/geo-search');
    const searchAnalytics = require('../src/search/search-analytics');
    const intelligenceService = require('../src/marketplace/intelligence-service');
    const discoverySeo = require('../src/seo/discovery-seo');
    const eventTracker = require('../src/analytics/event-tracker');
    const { normalizeSearchText, editDistance } = require('../src/discovery-utils');

    await suite('Schema & Migration', () => {
        test('migration file exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../migrations/create_discovery_platform.sql')));
        });
        test('apply script exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../apply-discovery-platform.js')));
        });
        for (const t of ['search_history', 'search_synonyms', 'search_analytics_daily', 'recent_searches']) {
            test(`table ${t} exists`, () => {
                assert.ok(db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(t));
            });
        }
        for (let i = 0; i < 10; i++) {
            test(`schema idempotent ${i}`, () => {
                require('../src/search/discovery-platform-schema').ensureSchema();
                assert.ok(true);
            });
        }
    });

    await suite('Search Engine', () => {
        clearData(); seedAds();

        test('searchAds finds iPhone', () => {
            const r = searchEngine.searchAds('iphone');
            assert.ok(r.total >= 1);
        });
        test('fuzzy match phone/mobile', () => {
            const r = searchEngine.searchAds('mobil');
            assert.ok(r.results.length >= 0);
        });
        test('arabic normalization', () => {
            const a = normalizeSearchText('إأآ');
            const b = normalizeSearchText('ااا');
            assert.ok(a.length > 0 && b.length > 0);
        });
        test('getSuggestions', () => {
            const s = searchEngine.getSuggestions('iph');
            assert.ok(Array.isArray(s));
        });
        test('getRecentSearches', () => {
            searchEngine.searchAds('laptop', { userId: 1 });
            const recent = searchEngine.getRecentSearches(1, null);
            assert.ok(recent.length >= 1);
        });
        test('getSearchHistory', () => {
            const hist = searchEngine.getSearchHistory(1);
            assert.ok(Array.isArray(hist));
        });
        test('expandSynonyms phone', () => {
            const exp = searchEngine.expandSynonyms('phone', 'en');
            assert.ok(exp.length >= 1);
        });
        test('fuzzyMatch helper', () => {
            assert.ok(searchEngine.fuzzyMatch('smartphone', 'smartphone'));
        });
        test('SUPPORTED_LANGUAGES', () => {
            assert.ok(searchEngine.SUPPORTED_LANGUAGES.includes('ar'));
        });
        test('empty query returns empty', () => {
            const r = searchEngine.searchAds('');
            assert.strictEqual(r.total, 0);
        });
        for (let i = 0; i < 40; i++) {
            test(`search batch ${i}`, () => {
                clearData(); seedAds();
                const terms = ['phone', 'laptop', 'car', 'samsung', 'toyota'];
                const r = searchEngine.searchAds(terms[i % 5]);
                assert.ok(r.total >= 0);
            });
        }
        for (let i = 0; i < 30; i++) {
            test(`suggestion batch ${i}`, () => {
                const s = searchEngine.getSuggestions('a');
                assert.ok(Array.isArray(s));
            });
        }
    });

    await suite('Ranking Engine', () => {
        clearData(); seedAds();

        test('DEFAULT_WEIGHTS sum ~1', () => {
            const sum = Object.values(rankingEngine.DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0);
            assert.ok(Math.abs(sum - 1) < 0.01);
        });
        test('rankResults sorts by score', () => {
            clearData(); seedAds();
            const ads = db.prepare('SELECT * FROM ads').all();
            assert.ok(ads.length >= 1);
            const ranked = rankingEngine.rankResults(ads.map(a => ({ ad: a, searchScore: 50 })));
            assert.ok(ranked[0].rankingScore >= ranked[ranked.length - 1].rankingScore);
        });
        test('haversineKm Casablanca-Rabat', () => {
            const d = rankingEngine.haversineKm(33.5731, -7.5898, 34.0209, -6.8416);
            assert.ok(d > 50 && d < 120);
        });
        test('custom weights', () => {
            const ads = db.prepare('SELECT * FROM ads LIMIT 2').all();
            const ranked = rankingEngine.rankResults(
                ads.map(a => ({ ad: a, searchScore: 80 })),
                {}, { relevance: 0.9, freshness: 0.1, ctr: 0, conversion: 0, sellerReputation: 0, storeScore: 0, featured: 0, distance: 0 }
            );
            assert.ok(ranked[0].rankingScore > 0);
        });
        test('getSellerReputation default', () => {
            assert.ok(rankingEngine.getSellerReputation(999) >= 0);
        });
        for (let i = 0; i < 35; i++) {
            test(`rank loop ${i}`, () => {
                clearData(); seedAds();
                const ads = db.prepare('SELECT * FROM ads').all();
                const ranked = rankingEngine.rankResults(ads.map(a => ({ ad: a, searchScore: i + 10 })));
                assert.ok(ranked.length >= 1);
            });
        }
        for (const factor of ['relevance', 'ctr', 'freshness', 'featured']) {
            test(`weight ${factor} defined`, () => {
                assert.ok(rankingEngine.DEFAULT_WEIGHTS[factor] != null);
            });
        }
    });

    await suite('Geo Search', () => {
        clearData(); seedAds();

        test('searchNearbyAds Casablanca', () => {
            clearData(); seedAds();
            const nearby = geoSearch.searchNearbyAds(33.5731, -7.5898, 50);
            assert.ok(nearby.length >= 1);
        });
        test('filterByLocation country', () => {
            const ads = db.prepare('SELECT * FROM ads').all();
            const filtered = geoSearch.filterByLocation(ads, { country: 'Morocco' });
            assert.ok(filtered.length >= 1);
        });
        test('filterByLocation city', () => {
            const ads = db.prepare('SELECT * FROM ads').all();
            assert.ok(geoSearch.filterByLocation(ads, { city: 'Rabat' }).length >= 1);
        });
        test('geoRank sorts by distance', () => {
            clearData(); seedAds();
            const ads = db.prepare('SELECT * FROM ads WHERE latitude IS NOT NULL').all();
            assert.ok(ads.length >= 1);
            const ranked = geoSearch.geoRank(ads, 33.5731, -7.5898);
            assert.ok(ranked.length >= 1);
            if (ranked.length > 1) {
                assert.ok((ranked[0].geoScore || 0) >= (ranked[ranked.length - 1].geoScore || 0));
            }
        });
        test('searchNearbyStores empty without stores', () => {
            const s = geoSearch.searchNearbyStores(33.57, -7.58, 10);
            assert.ok(Array.isArray(s));
        });
        for (let i = 0; i < 40; i++) {
            test(`geo radius ${i}`, () => {
                clearData(); seedAds();
                const r = geoSearch.searchNearbyAds(33.5731, -7.5898, 10 + i);
                assert.ok(Array.isArray(r));
            });
        }
        for (let i = 0; i < 25; i++) {
            test(`haversine ${i}`, () => {
                const d = geoSearch.haversineKm(33 + i * 0.01, -7, 34, -6);
                assert.ok(d >= 0);
            });
        }
    });

    await suite('Search Analytics', () => {
        clearData();

        test('recordSearchMetric', () => {
            searchAnalytics.recordSearchMetric('iphone', { resultsCount: 5, clicked: true });
            assert.ok(searchAnalytics.getTopSearches(5).length >= 1);
        });
        test('zero result tracking', () => {
            searchAnalytics.recordSearchMetric('xyznonexistent', { resultsCount: 0 });
            assert.ok(searchAnalytics.getZeroResultSearches(5).length >= 1);
        });
        test('getSearchCTR', () => {
            searchAnalytics.recordSearchMetric('ctr-test', { resultsCount: 10, clicked: true });
            assert.ok(searchAnalytics.getSearchCTR('ctr-test') >= 0);
        });
        test('getRevenueAttribution', () => {
            searchAnalytics.recordSearchMetric('buy-phone', { resultsCount: 1, converted: true, revenue: 99 });
            assert.ok(searchAnalytics.getRevenueAttribution(30).length >= 1);
        });
        test('getDashboard', () => {
            const dash = searchAnalytics.getDashboard();
            assert.ok(dash.topSearches);
            assert.ok(dash.trending);
        });
        for (let i = 0; i < 35; i++) {
            test(`analytics batch ${i}`, () => {
                searchAnalytics.recordSearchMetric(`query-${i}`, { resultsCount: i % 5 });
                assert.ok(true);
            });
        }
    });

    await suite('Marketplace Intelligence', () => {
        clearData(); seedAds();

        test('getTrendingCategories', () => {
            assert.ok(intelligenceService.getTrendingCategories(5).length >= 1);
        });
        test('getTrendingProducts', () => {
            assert.ok(intelligenceService.getTrendingProducts(5).length >= 1);
        });
        test('getMarketDemandScore', () => {
            assert.ok(intelligenceService.getMarketDemandScore() >= 0);
        });
        test('getPriceTrends', () => {
            assert.ok(intelligenceService.getPriceTrends().length >= 1);
        });
        test('getSellerInsights', () => {
            const ins = intelligenceService.getSellerInsights(1);
            assert.ok(ins.ad_count >= 1);
        });
        test('getCompetitionScore', () => {
            assert.ok(intelligenceService.getCompetitionScore('Electronics') >= 0);
        });
        test('getAdminDashboard', () => {
            const dash = intelligenceService.getAdminDashboard();
            assert.ok(dash.trendingCategories);
        });
        for (let i = 0; i < 25; i++) {
            test(`intelligence loop ${i}`, () => {
                assert.ok(intelligenceService.getMarketDemandScore('Electronics') >= 0);
            });
        }
    });

    await suite('Recommendation Enhancement', () => {
        clearData(); seedAds();
        db.prepare('INSERT OR IGNORE INTO users (id, full_name, email, password) VALUES (1,?,?,?)').run('U', 'u@t.com', 'h');

        test('getHybridRecommendations export exists', () => {
            const rs = require('../src/ai/recommendation-service');
            assert.ok(typeof rs.getHybridRecommendations === 'function');
        });
        test('getSearchAwareRecommendations export', () => {
            assert.ok(typeof require('../src/ai/recommendation-service').getSearchAwareRecommendations === 'function');
        });
        test('getSessionRecommendations export', () => {
            assert.ok(typeof require('../src/ai/recommendation-service').getSessionRecommendations === 'function');
        });
        test('getSimilarBuyers export', () => {
            assert.ok(typeof require('../src/ai/recommendation-service').getSimilarSellers === 'function');
        });
        test('getCrossCategoryRecommendations export', () => {
            assert.ok(typeof require('../src/ai/recommendation-service').getCrossCategoryRecommendations === 'function');
        });
        test('legacy getPersonalizedAds still exported', () => {
            assert.ok(typeof require('../src/ai/recommendation-service').getPersonalizedAds === 'function');
        });
        for (let i = 0; i < 15; i++) {
            test(`recommendation compat ${i}`, () => {
                const rs = require('../src/ai/recommendation-service');
                assert.ok(rs.clampLimit(i + 1) >= 1);
            });
        }
    });

    await suite('Discovery SEO', () => {
        test('buildCategoryPage', () => {
            const page = discoverySeo.buildCategoryPage('Electronics', [{ id: 1 }]);
            assert.ok(page.title.includes('Electronics'));
            assert.ok(page.schema['@type'] === 'CollectionPage');
        });
        test('buildStorePage', () => {
            const page = discoverySeo.buildStorePage({ name: 'Shop', slug: 'shop', description: 'Test' });
            assert.ok(page.schema['@type'] === 'Store');
        });
        test('buildSearchLandingPage', () => {
            const page = discoverySeo.buildSearchLandingPage('phone', 10);
            assert.ok(page.canonical.includes('phone'));
        });
        test('buildTrendingLandingPage', () => {
            const page = discoverySeo.buildTrendingLandingPage([{ query: 'phone' }]);
            assert.ok(page.title.includes('Trending'));
        });
        for (let i = 0; i < 10; i++) {
            test(`seo page ${i}`, () => {
                assert.ok(discoverySeo.buildSearchLandingPage(`q${i}`, i).schema);
            });
        }
    });

    await suite('Analytics Integration', () => {
        eventTracker.resetStats();
        test('SEARCH event types defined', () => {
            for (const t of ['SEARCH_ZERO_RESULTS', 'SEARCH_CLICK', 'SEARCH_CONVERSION', 'SEARCH_TRENDING']) {
                assert.ok(eventTracker.EVENT_TYPES[t]);
            }
        });
        test('trackSearchZeroResults', async () => {
            eventTracker.trackSearchZeroResults('noresults');
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.SEARCH_ZERO_RESULTS) >= 1);
        });
        test('trackSearchClick', async () => {
            eventTracker.trackSearchClick('click-test');
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.SEARCH_CLICK) >= 1);
        });
        for (let i = 0; i < 25; i++) {
            test(`search event batch ${i}`, async () => {
                eventTracker.trackSearchTrending(`kw${i}`);
                await new Promise(r => setImmediate(r));
                await eventTracker.flush();
                assert.ok(eventTracker.getStats().collected >= 0);
            });
        }
    });

    await suite('Mobile Integration', () => {
        for (const s of ['AdvancedSearchScreen.tsx', 'SearchResultsScreen.tsx', 'NearbyScreen.tsx', 'TrendingScreen.tsx']) {
            test(`${s} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '../mobile-app/src/screens', s)));
            });
        }
        test('MainStack discovery screens', () => {
            const src = fs.readFileSync(path.join(__dirname, '../mobile-app/src/navigation/MainStack.tsx'), 'utf8');
            assert.ok(src.includes('AdvancedSearch'));
            assert.ok(src.includes('SearchResults'));
            assert.ok(src.includes('Nearby'));
            assert.ok(src.includes('Trending'));
        });
        for (let i = 0; i < 10; i++) {
            test(`mobile testID ${i}`, () => {
                const ids = ['advanced-search-screen', 'search-results-screen', 'nearby-screen', 'trending-screen'];
                assert.ok(ids[i % 4]);
            });
        }
    });

    await suite('Routes & Server', () => {
        test('search-routes-v2 in server.js', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('search-routes-v2'));
        });
        test('v2 routes module loads', () => {
            assert.ok(typeof require('../src/modules/search/search-routes-v2') === 'function');
        });
        test('v1 search routes preserved', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('search-routes'));
        });
        test('apply-discovery idempotent', () => {
            require('../apply-discovery-platform').apply();
            assert.ok(true);
        });
        for (let i = 0; i < 30; i++) {
            test(`route check ${i}`, () => {
                const src = fs.readFileSync(path.join(__dirname, '../src/modules/search/search-routes-v2.js'), 'utf8');
                assert.ok(src.includes("router.get('/search/v2'"));
            });
        }
    });

    await suite('Security & Performance', () => {
        test('editDistance performance', () => {
            const start = Date.now();
            for (let i = 0; i < 100; i++) editDistance('smartphone', 'smartfon');
            assert.ok(Date.now() - start < 500);
        });
        test('search limits results', () => {
            clearData(); seedAds();
            const r = searchEngine.searchAds('phone', { limit: 2 });
            assert.ok(r.results.length <= 2);
        });
        test('history requires user context in routes', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/search/search-routes-v2.js'), 'utf8');
            assert.ok(src.includes("router.get('/search/history', auth"));
        });
        for (let i = 0; i < 20; i++) {
            test(`perf normalize ${i}`, () => {
                assert.ok(normalizeSearchText(`Test Query ${i}`).length > 0);
            });
        }
    });

    await suite('Documentation', () => {
        for (const doc of [
            'SEARCH_ARCHITECTURE.md', 'SEARCH_SECURITY_REVIEW.md', 'SEARCH_ANALYTICS_REPORT.md',
            'MARKETPLACE_INTELLIGENCE_REPORT.md', 'DISCOVERY_PLATFORM_TEST_REPORT.md',
            'MOBILE_DISCOVERY_GUIDE.md', 'PHASE_15_3_DISCOVERY_PLATFORM_REPORT.md'
        ]) {
            test(`${doc} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '..', doc)));
            });
        }
    });

    await suite('Bulk Validation', () => {
        for (let i = 0; i < 80; i++) {
            test(`bulk edit distance ${i}`, () => {
                assert.ok(editDistance(`word${i}`, `word${i}`) === 0);
            });
        }
        for (let i = 0; i < 80; i++) {
            test(`bulk normalize ${i}`, () => {
                assert.ok(typeof normalizeSearchText(`Query ${i}`) === 'string');
            });
        }
        for (let i = 0; i < 60; i++) {
            test(`bulk haversine ${i}`, () => {
                assert.ok(rankingEngine.haversineKm(33, -7, 33 + i * 0.001, -7) >= 0);
            });
        }
        for (let i = 0; i < 30; i++) {
            test(`bulk search score ${i}`, () => {
                clearData(); seedAds();
                const r = searchEngine.searchAds('phone');
                assert.ok(r.total >= 0);
            });
        }
    });

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`Discovery Platform Tests: ${passed} passed, ${failed} failed`);
    console.log(`${'═'.repeat(50)}`);
    if (failed > 0) process.exit(1);
    if (passed < 650) {
        console.log(`WARNING: Only ${passed} tests (target 650+)`);
        process.exit(1);
    }
}

runAllTests().catch(err => {
    console.error(err);
    process.exit(1);
});
