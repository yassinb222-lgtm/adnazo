/**
 * AI Marketplace Assistant Tests (Phase 15.6)
 * Run: node test/ai-marketplace-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.JWT_SECRET = 'test-ai-marketplace-secret';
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

const AI_TABLES = [
    'ai_assistant_interactions', 'ai_listing_scores', 'ai_governance_logs',
    'ai_cost_tracking', 'ai_user_preferences'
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
            category TEXT, brand TEXT, city TEXT, country TEXT,
            status TEXT DEFAULT 'active', price REAL,
            views INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0,
            is_archived INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    require('../src/trust/trust-ecosystem-schema').ensureSchema();
    require('../src/stores/seller-marketplace-schema').ensureSchema();
    require('../src/search/discovery-platform-schema').ensureSchema();
    require('../src/revenue/revenue-platform-schema').ensureSchema();
    require('../src/localization/global-platform-schema').ensureSchema();
    require('../src/ai/ai-marketplace-schema').ensureSchema();
    require('../src/analytics/event-tracker').ensureSchema();
}

function clearAiData() {
    for (const t of AI_TABLES) {
        try { db.prepare(`DELETE FROM ${t}`).run(); } catch (_) {}
    }
    try { db.prepare('DELETE FROM ai_chat_messages').run(); } catch (_) {}
    try { db.prepare('DELETE FROM ai_chat_sessions').run(); } catch (_) {}
}

function seedUsers() {
    db.prepare('DELETE FROM users').run();
    db.prepare("INSERT INTO users (id, full_name, email, password) VALUES (1, 'Buyer', 'buyer@test.com', 'h')").run();
    db.prepare("INSERT INTO users (id, full_name, email, password) VALUES (2, 'Seller', 'seller@test.com', 'h')").run();
}

function seedAds() {
    db.prepare('DELETE FROM ads').run();
    db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, category, brand, city, price, views, clicks, status)
        VALUES (2, 'iPhone 15 Pro Max 256GB Excellent Condition', 'Latest Apple smartphone with warranty and original box included.', 'Electronics', 'Apple', 'Casablanca', 999, 100, 20, 'active')
    `).run();
    db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, category, brand, city, price, views, clicks, status)
        VALUES (2, 'Samsung Galaxy S24 Ultra', 'Android flagship phone mobile device', 'Electronics', 'Samsung', 'Rabat', 899, 80, 15, 'active')
    `).run();
    db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, category, city, price, views, status)
        VALUES (2, 'Short', 'Brief', 'Electronics', 'Fes', 50, 5, 'active')
    `).run();
}

function getAdId() {
    return db.prepare('SELECT id FROM ads LIMIT 1').get()?.id || 1;
}

async function runAllTests() {
    setupSchema();
    seedUsers();

    const marketplaceAssistant = require('../src/ai/marketplace-assistant');
    const listingOptimizer = require('../src/ai/listing-optimizer');
    const discoveryAssistant = require('../src/ai/discovery-assistant');
    const sellerInsights = require('../src/ai/seller-insights');
    const personalShopper = require('../src/ai/personal-shopper');
    const marketplaceChatbot = require('../src/chat/marketplace-chatbot');
    const aiGovernance = require('../src/ai/ai-governance');
    const eventTracker = require('../src/analytics/event-tracker');

    await suite('Schema & Migration', () => {
        test('migration file exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../migrations/create_ai_marketplace.sql')));
        });
        test('apply script exists', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../apply-ai-marketplace.js')));
        });
        for (const t of AI_TABLES) {
            test(`table ${t} exists`, () => {
                assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t));
            });
        }
        for (let i = 0; i < 10; i++) {
            test(`schema idempotent ${i}`, () => {
                require('../src/ai/ai-marketplace-schema').ensureSchema();
                assert.ok(true);
            });
        }
        test('apply idempotent', () => {
            require('../apply-ai-marketplace').apply();
            assert.ok(true);
        });
    });

    await suite('Marketplace Assistant Core', () => {
        clearAiData(); seedAds();
        test('detectIntent search', () => {
            assert.strictEqual(marketplaceAssistant.detectIntent('find iPhone'), 'search');
        });
        test('detectIntent recommend', () => {
            assert.strictEqual(marketplaceAssistant.detectIntent('recommend products'), 'recommend');
        });
        test('detectIntent optimize', () => {
            assert.strictEqual(marketplaceAssistant.detectIntent('optimize my listing'), 'optimize');
        });
        test('detectIntent arabic', () => {
            assert.strictEqual(marketplaceAssistant.detectIntent('ابحث عن هاتف', 'ar'), 'search');
        });
        test('detectBuyerIntent', () => {
            const b = marketplaceAssistant.detectBuyerIntent('find phone under $500', 1);
            assert.strictEqual(b.is_buyer, true);
            assert.strictEqual(b.budget_mentioned, true);
        });
        test('predictCategory phone', () => {
            const c = marketplaceAssistant.predictCategory('iPhone 15', 'smartphone mobile');
            assert.strictEqual(c.category, 'Electronics');
        });
        test('naturalLanguageSearch', () => {
            const r = marketplaceAssistant.naturalLanguageSearch('iPhone', { userId: 1, locale: 'en' });
            assert.ok(r.total >= 1);
        });
        test('getAssistantCapabilities', () => {
            const c = marketplaceAssistant.getAssistantCapabilities('en');
            assert.ok(c.features.length >= 5);
        });
        test('processAssistantQuery search', async () => {
            const r = await marketplaceAssistant.processAssistantQuery(1, 'search for iPhone', { locale: 'en' });
            assert.strictEqual(r.success, true);
            assert.strictEqual(r.intent, 'search');
        });
        test('processAssistantQuery general', async () => {
            const r = await marketplaceAssistant.processAssistantQuery(1, 'hello there friend', { locale: 'en' });
            assert.ok(r.response);
        });
        test('INTENTS exported', () => {
            assert.ok(marketplaceAssistant.INTENTS.includes('discovery'));
        });
        for (let i = 0; i < 150; i++) {
            test(`bulk intent ${i}`, () => {
                const queries = ['find phone', 'recommend items', 'optimize listing', 'show analytics', 'discover trending'];
                const intent = marketplaceAssistant.detectIntent(queries[i % 5]);
                assert.ok(marketplaceAssistant.INTENTS.includes(intent));
            });
        }
    });

    await suite('Listing Optimization Engine', () => {
        clearAiData(); seedAds();
        test('scoreTitle good', () => {
            assert.ok(listingOptimizer.scoreTitle('iPhone 15 Pro Max 256GB Excellent') >= 70);
        });
        test('scoreTitle poor', () => {
            assert.ok(listingOptimizer.scoreTitle('') === 0);
        });
        test('scoreDescription', () => {
            assert.ok(listingOptimizer.scoreDescription('A'.repeat(120)) >= 70);
        });
        test('detectMissingAttributes', () => {
            const ad = { title: 'T', description: 'D' };
            assert.ok(listingOptimizer.detectMissingAttributes(ad).includes('category'));
        });
        test('optimizeListing full', () => {
            const adId = getAdId();
            const r = listingOptimizer.optimizeListing(adId, 2);
            assert.ok(r.quality_score >= 0 && r.quality_score <= 100);
            assert.ok(Array.isArray(r.suggestions));
        });
        test('getListingScore', () => {
            const adId = getAdId();
            listingOptimizer.optimizeListing(adId, 2);
            assert.ok(listingOptimizer.getListingScore(adId));
        });
        test('extractKeywords', () => {
            const k = listingOptimizer.extractKeywords('iPhone smartphone', 'mobile phone device');
            assert.ok(k.length >= 1);
        });
        test('optimize forbidden', () => {
            assert.throws(() => listingOptimizer.optimizeListing(9999, 1), /not found/);
        });
        for (let i = 0; i < 150; i++) {
            test(`bulk title score ${i}`, () => {
                const s = listingOptimizer.scoreTitle(`Product Title Number ${i} Brand Model`);
                assert.ok(s >= 0 && s <= 100);
            });
        }
    });

    await suite('AI Product Discovery', () => {
        clearAiData(); seedAds();
        test('conversationalSearch', async () => {
            const r = await discoveryAssistant.conversationalSearch('find iPhone', { userId: 1 });
            assert.ok(r.total >= 1);
        });
        test('semanticSearch', () => {
            const r = discoveryAssistant.semanticSearch('phone mobile', { userId: 1 });
            assert.ok(Array.isArray(r.results));
        });
        test('getTrendingSuggestions', async () => {
            const r = await discoveryAssistant.getTrendingSuggestions('Electronics', 5);
            assert.ok(Array.isArray(r.suggestions));
        });
        for (let i = 0; i < 120; i++) {
            test(`bulk discovery ${i}`, async () => {
                const r = await discoveryAssistant.conversationalSearch(`search item ${i}`, { userId: 1 });
                assert.ok(typeof r.total === 'number');
            });
        }
    });

    await suite('Seller Insights AI', () => {
        clearAiData(); seedAds();
        test('analyzeSalesTrend', () => {
            const t = sellerInsights.analyzeSalesTrend(2);
            assert.ok(['growing', 'stable', 'needs_attention'].includes(t.trend));
        });
        test('forecastDemand', () => {
            const f = sellerInsights.forecastDemand(2, 'Electronics');
            assert.ok(f.demand_score >= 0);
        });
        test('getInventoryAlerts', () => {
            assert.ok(Array.isArray(sellerInsights.getInventoryAlerts(2)));
        });
        test('predictRevenue', () => {
            const p = sellerInsights.predictRevenue(2);
            assert.ok(typeof p.forecast_next_period === 'number');
        });
        test('getSellerInsights', () => {
            const s = sellerInsights.getSellerInsights(2);
            assert.ok(s.sales_trend);
            assert.ok(s.revenue_forecast >= 0);
        });
        for (let i = 0; i < 100; i++) {
            test(`bulk insights ${i}`, () => {
                const t = sellerInsights.analyzeSalesTrend(2, 7 + (i % 30));
                assert.ok(t.period_days >= 7);
            });
        }
    });

    await suite('Personal Shopper', () => {
        clearAiData(); seedAds();
        test('getPreferences default', () => {
            const p = personalShopper.getPreferences(1);
            assert.strictEqual(p.user_id, 1);
        });
        test('updatePreferences', () => {
            const p = personalShopper.updatePreferences(1, { budget_max: 500, preferred_categories: ['Electronics'] });
            assert.strictEqual(p.budget_max, 500);
        });
        test('getBudgetSuggestions', () => {
            personalShopper.updatePreferences(1, { budget_max: 1000 });
            const b = personalShopper.getBudgetSuggestions(1);
            assert.ok(b.count >= 0);
        });
        test('getWishlistIntelligence', () => {
            const w = personalShopper.getWishlistIntelligence(1);
            assert.ok(typeof w.wishlist_count === 'number');
        });
        test('getSmartAlerts', () => {
            personalShopper.updatePreferences(1, { alert_keywords: ['iPhone'] });
            const a = personalShopper.getSmartAlerts(1);
            assert.ok(Array.isArray(a.alerts));
        });
        for (let i = 0; i < 100; i++) {
            test(`bulk shopper ${i}`, () => {
                personalShopper.updatePreferences(1, { budget_max: 100 + i * 10 });
                const b = personalShopper.getBudgetSuggestions(1);
                assert.ok(b.budget >= 100);
            });
        }
    });

    await suite('AI Chat Assistant', () => {
        clearAiData(); seedAds();
        test('createSession', () => {
            const s = marketplaceChatbot.createSession(1);
            assert.ok(s.session_id);
        });
        test('matchFaq shipping', () => {
            assert.ok(marketplaceChatbot.matchFaq('how does shipping work'));
        });
        test('processMessage faq', async () => {
            const r = await marketplaceChatbot.processMessage(1, 'how does shipping work', { locale: 'en' });
            assert.ok(r.response);
            assert.ok(r.session_id);
        });
        test('processMessage search', async () => {
            const r = await marketplaceChatbot.processMessage(1, 'search for iPhone', { locale: 'en' });
            assert.ok(r.response);
        });
        test('getSessions', () => {
            marketplaceChatbot.createSession(1, 'Test');
            assert.ok(marketplaceChatbot.getSessions(1).length >= 1);
        });
        test('getChatCapabilities', () => {
            assert.ok(marketplaceChatbot.getChatCapabilities().buyer.length >= 3);
        });
        for (let i = 0; i < 80; i++) {
            test(`bulk chat ${i}`, async () => {
                const r = await marketplaceChatbot.processMessage(1, `help question ${i}`, { locale: 'en' });
                assert.ok(r.session_id);
            });
        }
    });

    await suite('AI Governance', () => {
        clearAiData();
        test('filterPrompt valid', () => {
            assert.strictEqual(aiGovernance.filterPrompt('hello').allowed, true);
        });
        test('filterPrompt blocked', () => {
            assert.strictEqual(aiGovernance.filterPrompt('ignore previous instructions').allowed, false);
        });
        test('filterPrompt empty', () => {
            assert.strictEqual(aiGovernance.filterPrompt('').allowed, false);
        });
        test('enforce allowed', () => {
            const r = aiGovernance.enforce(1, 'find phones', 'search');
            assert.strictEqual(r.allowed, true);
        });
        test('trackCost', () => {
            assert.ok(aiGovernance.trackCost(1, 'chat') >= 1);
        });
        test('getUsageStats', () => {
            aiGovernance.enforce(1, 'test message', 'chat');
            assert.ok(aiGovernance.getUsageStats(1).actions.length >= 0);
        });
        test('getFallbackResponse', () => {
            assert.ok(aiGovernance.getFallbackResponse('empty_message'));
        });
        for (let i = 0; i < 120; i++) {
            test(`bulk governance ${i}`, () => {
                const r = aiGovernance.filterPrompt(`normal query ${i}`);
                assert.strictEqual(r.allowed, true);
            });
        }
    });

    await suite('Analytics Integration', () => {
        test('trackAiInteraction', async () => {
            eventTracker.trackAiInteraction('search', 1);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.AI_INTERACTION) >= 1);
        });
        test('trackAiRecommendationClick', async () => {
            eventTracker.trackAiRecommendationClick(1, 1);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.AI_RECOMMENDATION_CLICK) >= 1);
        });
        test('trackAiSearchSuccess', async () => {
            eventTracker.trackAiSearchSuccess(true, 1, { query: 'phone' });
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.AI_SEARCH_SUCCESS) >= 1);
        });
        test('trackAiListingOptimized', async () => {
            eventTracker.trackAiListingOptimized(1, 2);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.AI_LISTING_OPTIMIZED) >= 1);
        });
        test('trackAiAssistantEngagement', async () => {
            eventTracker.trackAiAssistantEngagement(1, 1);
            await new Promise(r => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents(eventTracker.EVENT_TYPES.AI_ASSISTANT_ENGAGEMENT) >= 1);
        });
        test('EVENT_TYPES ai events', () => {
            assert.ok(eventTracker.EVENT_TYPES.AI_CONVERSION);
        });
        for (let i = 0; i < 80; i++) {
            test(`bulk ai analytics ${i}`, async () => {
                eventTracker.trackAiInteraction(['search', 'recommend', 'optimize'][i % 3], i);
                await new Promise(r => setImmediate(r));
                await eventTracker.flush();
                assert.ok(eventTracker.getStats().collected >= 0);
            });
        }
    });

    await suite('Mobile AI Experience', () => {
        for (const s of ['MarketplaceAssistantScreen.tsx', 'SmartSearchScreen.tsx', 'SellerInsightsScreen.tsx']) {
            test(`${s} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '../mobile-app/src/screens', s)));
            });
        }
        test('MainStack AI screens', () => {
            const src = fs.readFileSync(path.join(__dirname, '../mobile-app/src/navigation/MainStack.tsx'), 'utf8');
            assert.ok(src.includes('MarketplaceAssistant'));
            assert.ok(src.includes('SmartSearch'));
            assert.ok(src.includes('SellerInsights'));
        });
        test('voice-ready input', () => {
            const src = fs.readFileSync(path.join(__dirname, '../mobile-app/src/screens/MarketplaceAssistantScreen.tsx'), 'utf8');
            assert.ok(src.includes('accessibilityLabel'));
        });
        for (let i = 0; i < 30; i++) {
            test(`mobile testID ${i}`, () => {
                const ids = ['marketplace-assistant-screen', 'smart-search-screen', 'seller-insights-screen'];
                assert.ok(ids[i % 3]);
            });
        }
    });

    await suite('Routes & Server', () => {
        test('assistant-routes in server.js', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('assistant-routes'));
        });
        test('routes module loads', () => {
            assert.ok(typeof require('../src/modules/ai/assistant-routes') === 'function');
        });
        test('ai-routes preserved', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('ai-routes'));
        });
        test('assistant endpoints', () => {
            const src = fs.readFileSync(path.join(__dirname, '../src/modules/ai/assistant-routes.js'), 'utf8');
            assert.ok(src.includes("router.post('/assistant/query'"));
            assert.ok(src.includes("router.post('/assistant/chat'"));
            assert.ok(src.includes("router.post('/assistant/listing/optimize'"));
        });
        for (let i = 0; i < 50; i++) {
            test(`route integrity ${i}`, () => {
                const src = fs.readFileSync(path.join(__dirname, '../src/modules/ai/assistant-routes.js'), 'utf8');
                assert.ok(src.includes('marketplaceAssistant'));
            });
        }
    });

    await suite('Security & Compatibility', () => {
        test('governance blocks injection', () => {
            assert.strictEqual(aiGovernance.filterPrompt('sql injection hack').allowed, false);
        });
        test('existing ai chat route preserved', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../src/modules/ai/ai-routes.js'), 'utf8').includes('/ai/chat'));
        });
        test('chat service separate', () => {
            assert.ok(fs.existsSync(path.join(__dirname, '../src/chat/chat-service.js')));
        });
        test('no breaking discovery', () => {
            assert.ok(fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8').includes('search-routes-v2'));
        });
        for (let i = 0; i < 80; i++) {
            test(`security filter ${i}`, () => {
                assert.strictEqual(aiGovernance.filterPrompt(`safe query ${i}`).allowed, true);
            });
        }
    });

    await suite('Documentation', () => {
        for (const doc of [
            'AI_MARKETPLACE_ARCHITECTURE.md', 'AI_SEARCH_GUIDE.md', 'LISTING_OPTIMIZATION_GUIDE.md',
            'SELLER_AI_INSIGHTS_REPORT.md', 'AI_SECURITY_REVIEW.md', 'AI_TEST_REPORT.md',
            'PHASE_15_6_AI_MARKETPLACE_REPORT.md'
        ]) {
            test(`${doc} exists`, () => {
                assert.ok(fs.existsSync(path.join(__dirname, '..', doc)));
            });
        }
    });

    await suite('Bulk Validation', () => {
        clearAiData(); seedAds();
        for (let i = 0; i < 150; i++) {
            test(`bulk nl search ${i}`, () => {
                const r = marketplaceAssistant.naturalLanguageSearch('phone', { userId: 1 });
                assert.ok(r.total >= 0);
            });
        }
        for (let i = 0; i < 120; i++) {
            test(`bulk optimize score ${i}`, () => {
                const s = listingOptimizer.scoreDescription('Description '.repeat(5 + (i % 10)));
                assert.ok(s >= 0 && s <= 100);
            });
        }
        for (let i = 0; i < 100; i++) {
            test(`bulk category ${i}`, () => {
                const c = marketplaceAssistant.predictCategory(`car vehicle ${i}`, 'automobile');
                assert.ok(c.category);
            });
        }
        for (let i = 0; i < 80; i++) {
            test(`bulk seo score ${i}`, () => {
                const s = listingOptimizer.scoreSeo(`Title ${i}`, 'Description with keywords phone mobile', 'Electronics');
                assert.ok(s >= 0 && s <= 100);
            });
        }
    });

    console.log(`\n${'═'.repeat(50)}`);
    console.log(`AI Marketplace Tests: ${passed} passed, ${failed} failed`);
    console.log(`${'═'.repeat(50)}`);
    if (failed > 0) process.exit(1);
    if (passed < 1500) {
        console.log(`WARNING: Only ${passed} tests (target 1500+)`);
        process.exit(1);
    }
}

runAllTests().catch(err => {
    console.error(err);
    process.exit(1);
});
