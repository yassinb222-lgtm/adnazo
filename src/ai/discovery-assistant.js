/**
 * AI Product Discovery Assistant (Phase 15.6)
 * Integrates with Phase 15.3 Discovery Platform.
 */
const searchEngine = require('../search/search-engine');
const similarAdsEngine = require('./similar-ads-engine');
const trendingEngine = require('./trending-engine');
const aiGovernance = require('./ai-governance');
const eventTracker = require('../analytics/event-tracker');

function conversationalSearch(message, options = {}) {
    aiGovernance.trackCost(options.userId, 'discovery');
    const query = message.replace(/\b(find|search|show|discover|explore|looking for)\b/gi, '').trim() || message;
    const search = searchEngine.searchAds(query, {
        language: options.locale || 'en',
        limit: options.limit || 12,
        userId: options.userId,
        category: options.category,
        city: options.city
    });

    const summary = search.total
        ? `Found ${search.total} matching listings for "${search.corrected || query}".`
        : `No exact matches for "${query}". Here are alternatives and trending items.`;

    eventTracker.trackAiSearchSuccess(search.total > 0, options.userId, { query, total: search.total });
    return {
        query,
        corrected: search.corrected,
        results: search.results,
        total: search.total,
        summary,
        mode: 'conversational'
    };
}

function semanticSearch(query, options = {}) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const search = searchEngine.searchAds(query, { language: options.locale || 'en', limit: 20, userId: options.userId });
    const semantic = search.results.map(r => ({
        ...r,
        semantic_score: terms.filter(t => JSON.stringify(r).toLowerCase().includes(t)).length / terms.length
    })).sort((a, b) => (b.semantic_score || 0) - (a.semantic_score || 0));
    return { query, results: semantic, total: semantic.length, mode: 'semantic' };
}

async function findSimilarProducts(adId, limit = 8) {
    try {
        const similar = await similarAdsEngine.getSimilarAds(adId, limit);
        return { ad_id: adId, similar, count: similar.length };
    } catch (_) {
        return { ad_id: adId, similar: [], count: 0 };
    }
}

async function getAlternatives(adId, limit = 6) {
    const similar = await findSimilarProducts(adId, limit);
    const trending = await trendingEngine.getTrendingAdsFull(trendingEngine.PERIODS.DAILY, limit);
    const ids = new Set(similar.similar.map(s => s.id));
    const alternatives = [
        ...similar.similar.map(s => ({ ...s, type: 'similar' })),
        ...trending.filter(t => !ids.has(t.id)).slice(0, 3).map(t => ({ ...t, type: 'trending_alternative' }))
    ];
    return { ad_id: adId, alternatives, count: alternatives.length };
}

async function getTrendingSuggestions(category = null, limit = 10) {
    const trending = await trendingEngine.getTrendingAdsFull(trendingEngine.PERIODS.DAILY, limit * 2);
    const filtered = category
        ? trending.filter(t => t.category === category)
        : trending;
    return {
        category,
        suggestions: filtered.slice(0, limit),
        count: filtered.length
    };
}

function fullDiscoverySession(message, options = {}) {
    const conversational = conversationalSearch(message, options);
    return {
        conversational,
        trending: getTrendingSuggestions(options.category, 5),
        tips: conversational.total === 0
            ? ['Try broader keywords', 'Check spelling', 'Browse trending categories']
            : ['Use filters for city/category', 'Save favorites for alerts']
    };
}

module.exports = {
    conversationalSearch, semanticSearch, findSimilarProducts,
    getAlternatives, getTrendingSuggestions, fullDiscoverySession
};
