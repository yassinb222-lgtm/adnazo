/**
 * AI Similar Ads Engine (Phase 14.3)
 *
 * Computes ad similarity using category, tag, title, and advertiser signals.
 */
const pool = require('../../db');
const { scoreAdSimilarity, normalizeSearchText, buildSearchTerms } = require('../discovery-utils');

const WEIGHTS = {
    category: 0.30,
    tag: 0.25,
    title: 0.25,
    advertiser: 0.20
};

function tokenize(text) {
    return buildSearchTerms(normalizeSearchText(text || ''));
}

function extractTags(ad) {
    const tags = [];
    if (ad.tags) {
        try {
            const parsed = typeof ad.tags === 'string' ? JSON.parse(ad.tags) : ad.tags;
            if (Array.isArray(parsed)) tags.push(...parsed);
        } catch (_) {
            tags.push(...String(ad.tags).split(/[,;|]/).map((t) => t.trim()).filter(Boolean));
        }
    }
    if (ad.brand) tags.push(ad.brand);
    if (ad.product_name) tags.push(ad.product_name);
    if (ad.platform) tags.push(ad.platform);
    return tags.map((t) => normalizeSearchText(t)).filter(Boolean);
}

function jaccardSimilarity(setA, setB) {
    if (setA.size === 0 && setB.size === 0) return 0;
    let intersection = 0;
    for (const item of setA) {
        if (setB.has(item)) intersection++;
    }
    const union = setA.size + setB.size - intersection;
    return union === 0 ? 0 : intersection / union;
}

function titleSimilarity(titleA, titleB) {
    const tokensA = new Set(tokenize(titleA));
    const tokensB = new Set(tokenize(titleB));
    return jaccardSimilarity(tokensA, tokensB);
}

function categorySimilarity(adA, adB) {
    if (!adA.category || !adB.category) return 0;
    return adA.category.toLowerCase() === adB.category.toLowerCase() ? 1 : 0;
}

function tagSimilarity(adA, adB) {
    const tagsA = new Set(extractTags(adA));
    const tagsB = new Set(extractTags(adB));
    return jaccardSimilarity(tagsA, tagsB);
}

function advertiserSimilarity(adA, adB) {
    if (!adA.advertiser_id || !adB.advertiser_id) return 0;
    return adA.advertiser_id === adB.advertiser_id ? 1 : 0;
}

function computeSimilarityScore(sourceAd, candidateAd) {
    if (!sourceAd || !candidateAd || sourceAd.id === candidateAd.id) {
        return { score: 0, breakdown: {} };
    }

    const catScore = categorySimilarity(sourceAd, candidateAd);
    const tagScore = tagSimilarity(sourceAd, candidateAd);
    const titleScore = titleSimilarity(sourceAd.title, candidateAd.title);
    const advScore = advertiserSimilarity(sourceAd, candidateAd);

    const legacyScore = scoreAdSimilarity(sourceAd, candidateAd);
    const legacyNormalized = Math.min(legacyScore / 10, 1);

    const weighted =
        catScore * WEIGHTS.category +
        tagScore * WEIGHTS.tag +
        titleScore * WEIGHTS.title +
        advScore * WEIGHTS.advertiser;

    const combined = weighted * 0.7 + legacyNormalized * 0.3;

    return {
        score: Math.round(combined * 1000) / 1000,
        breakdown: {
            category: catScore,
            tag: tagScore,
            title: titleScore,
            advertiser: advScore,
            legacy: legacyNormalized
        }
    };
}

function findSimilarAds(sourceAd, candidateAds, limit = 6, minScore = 0.05) {
    if (!sourceAd) return [];

    return candidateAds
        .filter((ad) => ad.id !== sourceAd.id)
        .map((ad) => {
            const { score, breakdown } = computeSimilarityScore(sourceAd, ad);
            return { ad, score, breakdown };
        })
        .filter((entry) => entry.score >= minScore)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((entry) => ({
            ...entry.ad,
            similarityScore: entry.score,
            similarityBreakdown: entry.breakdown
        }));
}

async function getSimilarAds(adId, limit = 6) {
    const adResult = await pool.query(
        `SELECT * FROM ads WHERE id = $1 AND status = 'active'
         AND (is_archived IS NULL OR is_archived = false)`,
        [adId]
    );

    if (adResult.rows.length === 0) return { ad: null, similar: [] };

    const sourceAd = adResult.rows[0];

    const candidates = await pool.query(
        `SELECT * FROM ads WHERE status = 'active'
         AND (is_archived IS NULL OR is_archived = false) AND id != $1
         LIMIT 200`,
        [adId]
    );

    const similar = findSimilarAds(sourceAd, candidates.rows, limit);
    return { ad: sourceAd, similar };
}

async function getSimilarAdsByCategory(category, excludeId = null, limit = 6) {
    const result = await pool.query(
        `SELECT * FROM ads WHERE status = 'active'
         AND (is_archived IS NULL OR is_archived = false)
         AND category = $1 ${excludeId ? 'AND id != $2' : ''}
         ORDER BY views DESC, favorites DESC LIMIT $${excludeId ? 3 : 2}`,
        excludeId ? [category, excludeId, limit] : [category, limit]
    );
    return result.rows;
}

function explainSimilarity(sourceAd, candidateAd) {
    const { score, breakdown } = computeSimilarityScore(sourceAd, candidateAd);
    const reasons = [];
    if (breakdown.category > 0) reasons.push('Same category');
    if (breakdown.tag > 0.3) reasons.push('Shared tags');
    if (breakdown.title > 0.3) reasons.push('Similar title');
    if (breakdown.advertiser > 0) reasons.push('Same advertiser');
    return { score, breakdown, reasons };
}

module.exports = {
    WEIGHTS,
    tokenize,
    extractTags,
    jaccardSimilarity,
    titleSimilarity,
    categorySimilarity,
    tagSimilarity,
    advertiserSimilarity,
    computeSimilarityScore,
    findSimilarAds,
    getSimilarAds,
    getSimilarAdsByCategory,
    explainSimilarity
};
