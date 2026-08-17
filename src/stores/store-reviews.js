/**
 * Store Reviews Integration (Phase 15.1)
 * Connects storefronts with Phase 15.0 trust/reputation system.
 */
const reputationService = require('../trust/reputation-service');
const { db } = require('../../db');

function getStoreReputation(storeId) {
    const store = db.prepare('SELECT owner_id FROM stores WHERE id = ? AND deleted_at IS NULL').get(storeId);
    if (!store) return null;
    const rep = reputationService.getUserReputation(store.owner_id);
    return {
        store_id: storeId,
        owner_id: store.owner_id,
        rating: rep.avg_rating || 0,
        review_count: rep.review_count || 0,
        trust_score: rep.trust_score,
        trust_level: rep.trust_level,
        seller_score: rep.seller_score
    };
}

function getStoreRating(storeId) {
    const rep = getStoreReputation(storeId);
    if (!rep) return { rating: 0, review_count: 0 };
    return { rating: rep.rating, review_count: rep.review_count };
}

module.exports = { getStoreReputation, getStoreRating };
