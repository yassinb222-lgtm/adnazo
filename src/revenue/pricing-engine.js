/**
 * Dynamic Pricing Engine (Phase 15.4)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./revenue-platform-schema');

ensureSchema();

const BASE_PRICES = {
    featured_listing: 9.99,
    sponsored_search: 0.75,
    category_promotion: 19.99,
    homepage: 49.99,
    premium_badge: 19.99
};

const SEASONAL_MULTIPLIERS = {
    1: 0.9, 2: 0.9, 3: 1.0, 4: 1.0, 5: 1.05, 6: 1.05,
    7: 1.1, 8: 1.05, 9: 1.0, 10: 1.0, 11: 1.15, 12: 1.2
};

function getDemandScore(category = null) {
    try {
        const intelligence = require('../marketplace/intelligence-service');
        return intelligence.getMarketDemandScore(category);
    } catch (_) {
        return 50;
    }
}

function getSeasonalMultiplier() {
    const month = new Date().getMonth() + 1;
    return SEASONAL_MULTIPLIERS[month] || 1.0;
}

function calculateDynamicPrice(productType, { category = null, demandOverride = null } = {}) {
    const base = BASE_PRICES[productType];
    if (!base) throw new Error(`Unknown product type: ${productType}`);

    const demand = demandOverride ?? getDemandScore(category);
    const demandMultiplier = 0.8 + (demand / 100) * 0.4;
    const seasonal = getSeasonalMultiplier();
    const competition = category ? getCategoryCompetition(category) : 1.0;

    const price = Math.round(base * demandMultiplier * seasonal * competition * 100) / 100;
    return {
        product_type: productType,
        base_price: base,
        dynamic_price: price,
        demand_score: demand,
        seasonal_multiplier: seasonal,
        competition_multiplier: competition
    };
}

function getCategoryCompetition(category) {
    try {
        const score = require('../marketplace/intelligence-service').getCompetitionScore(category);
        return 0.9 + (score / 100) * 0.2;
    } catch (_) {
        return 1.0;
    }
}

function getCategoryPricing(category) {
    return {
        featured_listing: calculateDynamicPrice('featured_listing', { category }),
        category_promotion: calculateDynamicPrice('category_promotion', { category }),
        sponsored_search: calculateDynamicPrice('sponsored_search', { category })
    };
}

function getPromotionRecommendations(storeId, category = null) {
    const demand = getDemandScore(category);
    const prices = getCategoryPricing(category || 'General');
    const recommendations = [];
    if (demand > 70) {
        recommendations.push({ type: 'homepage', reason: 'High demand — maximize visibility', ...calculateDynamicPrice('homepage', { category }) });
    }
    if (demand > 40) {
        recommendations.push({ type: 'featured_listing', reason: 'Moderate demand — featured placement recommended', ...prices.featured_listing });
    }
    recommendations.push({ type: 'premium_badge', reason: 'Build trust with premium badge', ...calculateDynamicPrice('premium_badge', { category }) });
    return { store_id: storeId, demand_score: demand, recommendations };
}

module.exports = {
    BASE_PRICES, SEASONAL_MULTIPLIERS,
    calculateDynamicPrice, getCategoryPricing, getPromotionRecommendations,
    getDemandScore, getSeasonalMultiplier
};
