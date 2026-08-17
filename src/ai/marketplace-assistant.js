/**
 * AI Marketplace Assistant Core (Phase 15.6)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./ai-marketplace-schema');
const aiGovernance = require('./ai-governance');
const aiService = require('../../ai-service');
const searchEngine = require('../search/search-engine');
const localizationService = require('../localization/localization-service');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const INTENTS = ['search', 'recommend', 'optimize', 'insights', 'discovery', 'shop', 'order', 'faq', 'general'];

const INTENT_PATTERNS = {
    search: [/\b(search|find|look for|show me|browse)\b/i, /بحث|ابحث|أريد/i],
    recommend: [/\b(recommend|suggest|best|top picks)\b/i, /اقترح|أفضل/i],
    optimize: [/\b(optimize|improve|listing|title|description)\b/i, /حسّن|تحسين/i],
    insights: [/\b(insights|analytics|sales|performance|revenue)\b/i, /تحليل|إحصائ/i],
    discovery: [/\b(discover|explore|trending|similar|alternatives)\b/i, /اكتشف|رائج/i],
    shop: [/\b(budget|afford|under \$|personal shopper|wishlist)\b/i],
    order: [/\b(order|track|delivery|shipping|status)\b/i, /طلب|شحن/i],
    faq: [/\b(help|how do|what is|faq|support)\b/i, /مساعدة|كيف/i]
};

function detectIntent(message, locale = 'en') {
    const text = String(message || '');
    for (const [intent, patterns] of Object.entries(INTENT_PATTERNS)) {
        if (patterns.some(p => p.test(text))) return intent;
    }
    if (text.length < 20 && !text.includes('?')) return 'search';
    return 'general';
}

function detectBuyerIntent(message, userId = null) {
    const intent = detectIntent(message);
    const text = message.toLowerCase();
    return {
        intent,
        user_id: userId,
        is_buyer: ['search', 'recommend', 'discovery', 'shop', 'order', 'faq'].includes(intent),
        is_seller: ['optimize', 'insights'].includes(intent),
        urgency: /\b(urgent|asap|now|today)\b/i.test(text) ? 'high' : 'normal',
        budget_mentioned: /\$\d+|budget|under \d+/i.test(text)
    };
}

function predictCategory(title, description = '', locale = 'en') {
    const category = aiService.detectCategory(title, description);
    return { category, confidence: category !== 'Other' ? 0.85 : 0.4, locale };
}

function naturalLanguageSearch(query, options = {}) {
    const locale = localizationService.normalizeLocale(options.locale || 'en');
    const intent = detectIntent(query, locale);
    const searchQuery = query.replace(/\b(search for|find|show me|look for)\b/gi, '').trim() || query;
    const results = searchEngine.searchAds(searchQuery, {
        language: locale,
        limit: options.limit || 15,
        userId: options.userId,
        category: options.category,
        city: options.city,
        country: options.country
    });
    eventTracker.trackAiSearchSuccess(results.total > 0, options.userId, { query: searchQuery, total: results.total });
    return { intent, query: searchQuery, locale, ...results };
}

async function getRecommendations(userId, limit = 10) {
    try {
        const recService = require('./recommendation-service');
        const ads = await recService.getPersonalizedAds(userId, limit);
        return { recommendations: ads, source: 'recommendation-service' };
    } catch (_) {
        return aiService.aiRecommend(userId, limit);
    }
}

function getSellerOptimizationTips(adId, ownerId) {
    const listingOptimizer = require('./listing-optimizer');
    return listingOptimizer.optimizeListing(adId, ownerId);
}

async function processAssistantQuery(userId, message, options = {}) {
    const locale = localizationService.normalizeLocale(options.locale || 'en');
    const governed = aiGovernance.enforce(userId, message, 'chat');
    if (!governed.allowed) {
        return { success: false, response: governed.fallback, reason: governed.reason };
    }

    const intent = detectIntent(governed.sanitized, locale);
    const buyerIntent = detectBuyerIntent(governed.sanitized, userId);
    let response = { intent, buyer_intent: buyerIntent, locale, actions: [] };
    let text = '';

    switch (intent) {
        case 'search':
            response.search = naturalLanguageSearch(governed.sanitized, { userId, locale, ...options });
            text = response.search.total
                ? localizationService.translate('search', locale) + `: ${response.search.total} results for "${response.search.query}"`
                : `No results for "${response.search.query}". Try different keywords.`;
            response.actions.push({ type: 'search_results', count: response.search.total });
            break;
        case 'recommend': {
            response.recommendations = await getRecommendations(userId, options.limit || 8);
            const count = response.recommendations.recommendations?.length || response.recommendations.ads?.length || 0;
            text = count ? `Here are ${count} personalized recommendations for you.` : 'Browse trending items to build your profile.';
            response.actions.push({ type: 'recommendations', count });
            break;
        }
        case 'optimize':
            if (options.adId) {
                response.optimization = getSellerOptimizationTips(options.adId, userId);
                text = `Listing score: ${response.optimization.quality_score}/100. ${response.optimization.suggestions?.[0] || ''}`;
            } else {
                text = 'Share your listing ID to get optimization tips.';
            }
            break;
        case 'insights': {
            const sellerInsights = require('./seller-insights');
            response.insights = sellerInsights.getSellerInsights(userId);
            text = `Sales trend: ${response.insights.sales_trend}. Revenue forecast: ${response.insights.revenue_forecast}.`;
            break;
        }
        case 'discovery': {
            const discoveryAssistant = require('./discovery-assistant');
            response.discovery = await discoveryAssistant.conversationalSearch(governed.sanitized, { userId, locale });
            text = `Found ${response.discovery.results?.length || response.discovery.total || 0} products. ${response.discovery.summary || ''}`;
            break;
        }
        case 'shop': {
            const personalShopper = require('./personal-shopper');
            response.shopping = personalShopper.getBudgetSuggestions(userId, options.budget);
            text = `Based on your preferences, here are ${response.shopping.suggestions?.length || 0} budget-friendly picks.`;
            break;
        }
        default:
            text = locale === 'ar'
                ? 'مرحباً! يمكنني مساعدتك في البحث والتوصيات وتحسين الإعلانات.'
                : 'Hello! I can help you search, get recommendations, optimize listings, and analyze sales.';
    }

    response.response = text;
    recordInteraction(userId, options.sessionId, intent, governed.sanitized, text, locale);
    eventTracker.trackAiInteraction(intent, userId, { locale, success: true });
    return { success: true, ...response };
}

function recordInteraction(userId, sessionId, intent, message, response, locale) {
    db.prepare(`
        INSERT INTO ai_assistant_interactions (user_id, session_id, intent, message, response, locale)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, sessionId || null, intent, message, response, locale);
}

function getAssistantCapabilities(locale = 'en') {
    return {
        intents: INTENTS,
        languages: localizationService.getSupportedLanguages(),
        features: ['natural_language_search', 'recommendations', 'listing_optimization', 'seller_insights', 'discovery', 'personal_shopper'],
        locale: localizationService.getLocaleConfig(locale)
    };
}

module.exports = {
    INTENTS, detectIntent, detectBuyerIntent, predictCategory,
    naturalLanguageSearch, getRecommendations, getSellerOptimizationTips,
    processAssistantQuery, getAssistantCapabilities, recordInteraction
};
