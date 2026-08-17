/**
 * Listing Optimization Engine (Phase 15.6)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./ai-marketplace-schema');
const aiService = require('../../ai-service');
const aiGovernance = require('./ai-governance');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const REQUIRED_ATTRIBUTES = ['title', 'description', 'category', 'price', 'city'];

function scoreTitle(title) {
    if (!title) return 0;
    let score = 40;
    const len = title.length;
    if (len >= 20 && len <= 70) score += 30;
    else if (len >= 10) score += 15;
    if (/\d/.test(title)) score += 10;
    if (/[A-Z]/.test(title) && /[a-z]/.test(title)) score += 10;
    if (title === title.toUpperCase() && len > 10) score -= 15;
    return Math.min(100, Math.max(0, score));
}

function scoreDescription(description) {
    if (!description) return 0;
    let score = 30;
    const len = description.length;
    if (len >= 100 && len <= 500) score += 40;
    else if (len >= 50) score += 20;
    if (/\n/.test(description)) score += 10;
    if (description.split(/\s+/).length >= 15) score += 10;
    return Math.min(100, Math.max(0, score));
}

function scoreSeo(title, description, category) {
    let score = 20;
    if (category && title.toLowerCase().includes(category.toLowerCase().slice(0, 5))) score += 25;
    const keywords = extractKeywords(title, description);
    if (keywords.length >= 3) score += 25;
    if (description && description.length >= 80) score += 15;
    try {
        const seoTitle = aiService.generateSeoTitle?.(title);
        if (seoTitle && seoTitle.length <= 60) score += 15;
    } catch (_) {}
    return Math.min(100, score);
}

function extractKeywords(title, description) {
    const text = `${title} ${description}`.toLowerCase();
    const words = text.split(/\W+/).filter(w => w.length > 3);
    const freq = {};
    words.forEach(w => { freq[w] = (freq[w] || 0) + 1; });
    return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);
}

function scorePriceCompetitiveness(ad) {
    if (!ad.price || !ad.category) return 50;
    const peers = db.prepare(`
        SELECT price FROM ads WHERE category = ? AND status = 'active' AND price > 0 AND id != ?
    `).all(ad.category, ad.id);
    if (!peers.length) return 70;
    const avg = peers.reduce((s, p) => s + p.price, 0) / peers.length;
    const ratio = ad.price / avg;
    if (ratio >= 0.85 && ratio <= 1.1) return 95;
    if (ratio >= 0.7 && ratio <= 1.25) return 75;
    if (ratio < 0.7) return 60;
    return 40;
}

function detectMissingAttributes(ad) {
    const missing = [];
    for (const attr of REQUIRED_ATTRIBUTES) {
        if (!ad[attr] && ad[attr] !== 0) missing.push(attr);
    }
    if (!ad.brand) missing.push('brand');
    if (!ad.latitude && !ad.longitude) missing.push('location_coordinates');
    return missing;
}

function generateSuggestions(ad, scores, missing) {
    const suggestions = [];
    if (scores.title_score < 70) suggestions.push('Improve title: use 20-70 chars, include brand/model, avoid ALL CAPS');
    if (scores.description_score < 70) suggestions.push('Expand description to 100+ words with features and condition');
    if (scores.seo_score < 70) suggestions.push('Add category keywords to title and description');
    if (scores.price_score < 60) suggestions.push('Review pricing against similar listings in your category');
    if (missing.includes('price')) suggestions.push('Add a price to increase buyer trust');
    if (missing.includes('city')) suggestions.push('Add city/location for local discovery');
    if (missing.length === 0 && scores.quality_score >= 80) suggestions.push('Listing looks great — consider a promotion boost');
    return suggestions;
}

function optimizeListing(adId, ownerId) {
    aiGovernance.trackCost(ownerId, 'optimize');
    const ad = db.prepare(`
        SELECT * FROM ads WHERE id = ? AND (advertiser_id = ? OR advertiser_id IS NULL)
    `).get(adId, ownerId);
    if (!ad) throw new Error('Listing not found or forbidden');

    const missing = detectMissingAttributes(ad);
    const title_score = scoreTitle(ad.title);
    const description_score = scoreDescription(ad.description);
    const seo_score = scoreSeo(ad.title, ad.description, ad.category);
    const price_score = scorePriceCompetitiveness(ad);
    const completeness = Math.round(((REQUIRED_ATTRIBUTES.length - missing.length) / REQUIRED_ATTRIBUTES.length) * 100);
    const quality_score = Math.round(
        title_score * 0.25 + description_score * 0.25 + seo_score * 0.2 + price_score * 0.2 + completeness * 0.1
    );

    const optimized_title = ad.title?.length < 20
        ? `${ad.title || 'Product'} — ${ad.category || 'Quality'} ${ad.brand ? ad.brand + ' ' : ''}Listing`.slice(0, 70)
        : ad.title;

    const seo_keywords = extractKeywords(ad.title, ad.description);
    const suggestions = generateSuggestions(ad, { title_score, description_score, seo_score, price_score, quality_score }, missing);

    const result = {
        ad_id: adId,
        quality_score,
        title_score,
        description_score,
        seo_score,
        price_score,
        completeness_score: completeness,
        missing_attributes: missing,
        seo_keywords,
        optimized_title,
        suggestions
    };

    const suggestionsJson = JSON.stringify(suggestions);
    const existing = db.prepare('SELECT id FROM ai_listing_scores WHERE ad_id = ?').get(adId);
    if (existing) {
        db.prepare(`
            UPDATE ai_listing_scores SET owner_id=?, quality_score=?, title_score=?, description_score=?,
            seo_score=?, price_score=?, suggestions=?, scored_at=CURRENT_TIMESTAMP WHERE ad_id=?
        `).run(ownerId, quality_score, title_score, description_score, seo_score, price_score, suggestionsJson, adId);
    } else {
        db.prepare(`
            INSERT INTO ai_listing_scores (ad_id, owner_id, quality_score, title_score, description_score, seo_score, price_score, suggestions)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(adId, ownerId, quality_score, title_score, description_score, seo_score, price_score, suggestionsJson);
    }

    eventTracker.trackAiListingOptimized(adId, ownerId, { quality_score });
    return result;
}

function getListingScore(adId) {
    return db.prepare('SELECT * FROM ai_listing_scores WHERE ad_id = ?').get(adId);
}

module.exports = {
    optimizeListing, getListingScore, scoreTitle, scoreDescription,
    scoreSeo, scorePriceCompetitiveness, detectMissingAttributes, extractKeywords
};
