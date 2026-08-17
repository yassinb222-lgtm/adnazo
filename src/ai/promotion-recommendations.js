/**
 * AI Promotion Recommendations (Phase 15.4)
 * Integrates with Phase 14.3 AI recommendation engine.
 */
const pricingEngine = require('../revenue/pricing-engine');
const sponsoredEngine = require('../advertising/sponsored-ads-engine');
const searchAnalytics = require('../search/search-analytics');

function getBestPromotionTime(category = null) {
    const trending = searchAnalytics.getTrendingKeywords(5);
    const hour = new Date().getHours();
    const dayOfWeek = new Date().getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    return {
        recommended_hour: isWeekend ? 11 : (hour < 12 ? 10 : 19),
        recommended_days: isWeekend ? ['Saturday', 'Sunday'] : ['Tuesday', 'Thursday'],
        trending_keywords: trending.slice(0, 3),
        category
    };
}

function getBestBudgetSuggestion(campaignType = 'sponsored', category = null) {
    const demand = pricingEngine.getDemandScore(category);
    const baseDaily = demand > 70 ? 50 : demand > 40 ? 25 : 10;
    const total = baseDaily * 14;
    return {
        daily_budget: baseDaily,
        total_budget: total,
        bid_suggestion: demand > 60 ? 0.75 : 0.50,
        pricing_model: campaignType === 'brand' ? 'cpm' : 'cpc',
        demand_score: demand
    };
}

function getBestCategorySuggestion(storeCategories = []) {
    if (storeCategories.length) {
        return storeCategories.map(cat => ({
            category: cat,
            demand: pricingEngine.getDemandScore(cat),
            pricing: pricingEngine.getCategoryPricing(cat)
        })).sort((a, b) => b.demand - a.demand);
    }
    try {
        const intel = require('../marketplace/intelligence-service');
        return intel.getTrendingCategories(5).map(c => ({
            category: c.category,
            demand: pricingEngine.getDemandScore(c.category),
            ad_count: c.ad_count
        }));
    } catch (_) {
        return [];
    }
}

function estimateReach(budget, bidAmount = 0.5, pricingModel = 'cpc') {
    if (pricingModel === 'cpm') {
        const impressions = Math.floor((budget / bidAmount) * 1000);
        return { impressions, clicks: Math.floor(impressions * 0.02), estimated_reach: impressions };
    }
    const clicks = Math.floor(budget / bidAmount);
    return { clicks, impressions: clicks * 50, estimated_reach: clicks * 50 };
}

function estimateROI(budget, category = null, conversionRate = 0.03, avgOrderValue = 50) {
    const { clicks } = estimateReach(budget, 0.5, 'cpc');
    const conversions = Math.floor(clicks * conversionRate);
    const revenue = conversions * avgOrderValue;
    const roi = budget > 0 ? Math.round(((revenue - budget) / budget) * 10000) / 100 : 0;
    return {
        budget,
        estimated_clicks: clicks,
        estimated_conversions: conversions,
        estimated_revenue: revenue,
        estimated_roi: roi,
        category
    };
}

function getFullRecommendations(userId, { storeId, category, categories = [] } = {}) {
    return {
        user_id: userId,
        store_id: storeId,
        best_time: getBestPromotionTime(category),
        budget: getBestBudgetSuggestion('sponsored', category),
        categories: getBestCategorySuggestion(categories.length ? categories : (category ? [category] : [])),
        reach: estimateReach(getBestBudgetSuggestion('sponsored', category).total_budget),
        roi: estimateROI(getBestBudgetSuggestion('sponsored', category).total_budget, category),
        pricing: pricingEngine.getPromotionRecommendations(storeId, category)
    };
}

module.exports = {
    getBestPromotionTime,
    getBestBudgetSuggestion,
    getBestCategorySuggestion,
    estimateReach,
    estimateROI,
    getFullRecommendations
};
