/**
 * Buyer Personal Shopper (Phase 15.6)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./ai-marketplace-schema');
const recommendationService = require('./recommendation-service');
const trendingEngine = require('./trending-engine');
const aiGovernance = require('./ai-governance');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

function getPreferences(userId) {
    const row = db.prepare('SELECT * FROM ai_user_preferences WHERE user_id = ?').get(userId);
    if (row) {
        return {
            ...row,
            preferred_categories: row.preferred_categories ? JSON.parse(row.preferred_categories) : [],
            preferred_cities: row.preferred_cities ? JSON.parse(row.preferred_cities) : [],
            alert_keywords: row.alert_keywords ? JSON.parse(row.alert_keywords) : []
        };
    }
    return { user_id: userId, budget_max: null, preferred_categories: [], preferred_cities: [], alert_keywords: [] };
}

function updatePreferences(userId, prefs) {
    db.prepare(`
        INSERT INTO ai_user_preferences (user_id, budget_max, preferred_categories, preferred_cities, alert_keywords, updated_at)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
            budget_max = COALESCE(excluded.budget_max, budget_max),
            preferred_categories = COALESCE(excluded.preferred_categories, preferred_categories),
            preferred_cities = COALESCE(excluded.preferred_cities, preferred_cities),
            alert_keywords = COALESCE(excluded.alert_keywords, alert_keywords),
            updated_at = CURRENT_TIMESTAMP
    `).run(
        userId,
        prefs.budget_max ?? null,
        prefs.preferred_categories ? JSON.stringify(prefs.preferred_categories) : null,
        prefs.preferred_cities ? JSON.stringify(prefs.preferred_cities) : null,
        prefs.alert_keywords ? JSON.stringify(prefs.alert_keywords) : null
    );
    return getPreferences(userId);
}

function learnFromActivity(userId) {
    const viewed = db.prepare(`
        SELECT a.category, a.city, a.price FROM ad_views v
        JOIN ads a ON a.id = v.ad_id WHERE v.user_id = ? LIMIT 20
    `).all(userId);
    const categories = [...new Set(viewed.map(v => v.category).filter(Boolean))];
    const cities = [...new Set(viewed.map(v => v.city).filter(Boolean))];
    const prices = viewed.map(v => v.price).filter(p => p > 0);
    const budget = prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length * 1.2) : null;
    if (categories.length || cities.length || budget) {
        updatePreferences(userId, {
            preferred_categories: categories.slice(0, 5),
            preferred_cities: cities.slice(0, 3),
            budget_max: budget
        });
    }
    return getPreferences(userId);
}

async function getPersonalizedRecommendations(userId, limit = 10) {
    aiGovernance.trackCost(userId, 'recommend');
    learnFromActivity(userId);
    try {
        const ads = await recommendationService.getPersonalizedAds(userId, limit);
        eventTracker.trackAiRecommendationClick(null, userId, { type: 'personalized', count: ads.length });
        return { recommendations: ads, source: 'personalized' };
    } catch (_) {
        const trending = await trendingEngine.getTrendingAdsFull(trendingEngine.PERIODS.DAILY, limit);
        return { recommendations: trending, source: 'trending_fallback' };
    }
}

function getBudgetSuggestions(userId, budgetOverride = null) {
    const prefs = getPreferences(userId);
    const budget = budgetOverride || prefs.budget_max || 500;
    let query = `SELECT * FROM ads WHERE status = 'active' AND price > 0 AND price <= ?`;
    const params = [budget];
    if (prefs.preferred_categories?.length) {
        query += ` AND category IN (${prefs.preferred_categories.map(() => '?').join(',')})`;
        params.push(...prefs.preferred_categories);
    }
    query += ' ORDER BY views DESC LIMIT 15';
    const suggestions = db.prepare(query).all(...params);
    return {
        budget,
        preferences: prefs,
        suggestions,
        count: suggestions.length,
        message: suggestions.length
            ? `${suggestions.length} items under ${budget}`
            : 'Try increasing budget or broadening categories'
    };
}

function getWishlistIntelligence(userId) {
    const favorites = db.prepare(`
        SELECT a.* FROM favorites f JOIN ads a ON a.id = f.ad_id WHERE f.user_id = ?
    `).all(userId);
    const avgPrice = favorites.length
        ? favorites.reduce((s, f) => s + (f.price || 0), 0) / favorites.length
        : 0;
    const categories = [...new Set(favorites.map(f => f.category).filter(Boolean))];
    return {
        wishlist_count: favorites.length,
        avg_price: Math.round(avgPrice * 100) / 100,
        top_categories: categories.slice(0, 5),
        price_drop_alerts: favorites.filter(f => f.price > avgPrice * 0.9).map(f => f.id)
    };
}

function getSmartAlerts(userId) {
    const prefs = getPreferences(userId);
    const alerts = [];
    if (prefs.alert_keywords?.length) {
        for (const kw of prefs.alert_keywords) {
            const matches = db.prepare(`
                SELECT id, title, price FROM ads WHERE status = 'active'
                  AND (title LIKE ? OR description LIKE ?) LIMIT 3
            `).all(`%${kw}%`, `%${kw}%`);
            if (matches.length) alerts.push({ keyword: kw, matches });
        }
    }
    if (!alerts.length) alerts.push({ type: 'tip', message: 'Add alert keywords in preferences to get notified' });
    return { user_id: userId, alerts };
}

module.exports = {
    getPreferences, updatePreferences, learnFromActivity,
    getPersonalizedRecommendations, getBudgetSuggestions,
    getWishlistIntelligence, getSmartAlerts
};
