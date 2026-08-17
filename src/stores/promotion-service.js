/**
 * Seller Promotion Service (Phase 15.4)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../revenue/revenue-platform-schema');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const PROMOTION_TYPES = {
    featured_store: { price: 29.99, boost: 2.0, days: 7 },
    premium_badge: { price: 19.99, boost: 1.5, days: 30 },
    priority_ranking: { price: 14.99, boost: 1.8, days: 14 },
    homepage: { price: 49.99, boost: 3.0, days: 3 },
    category_spotlight: { price: 24.99, boost: 2.5, days: 7 }
};

function purchasePromotion(storeId, ownerId, promotionType, durationDays = null) {
    const store = db.prepare('SELECT * FROM stores WHERE id = ? AND owner_id = ? AND deleted_at IS NULL').get(storeId, ownerId);
    if (!store) throw new Error('Store not found or forbidden');

    const plan = PROMOTION_TYPES[promotionType];
    if (!plan) throw new Error(`Invalid promotion type: ${promotionType}`);

    const days = durationDays || plan.days;
    const expiresAt = new Date(Date.now() + days * 86400000).toISOString();

    const result = db.prepare(`
        INSERT INTO seller_promotions (store_id, owner_id, promotion_type, price_paid, priority_boost, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(storeId, ownerId, promotionType, plan.price, plan.boost, expiresAt);

    if (promotionType === 'premium_badge') {
        db.prepare(`
            UPDATE stores SET is_verified = 1, verification_badge = 'Premium Seller', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(storeId);
    }

    eventTracker.trackPromotionPurchase(result.lastInsertRowid, ownerId, { type: promotionType, price: plan.price });
    return getPromotion(result.lastInsertRowid);
}

function getPromotion(id) {
    return db.prepare('SELECT * FROM seller_promotions WHERE id = ? AND deleted_at IS NULL').get(id);
}

function getActivePromotions(storeId = null) {
    let query = `
        SELECT * FROM seller_promotions WHERE deleted_at IS NULL AND status = 'active'
          AND (expires_at IS NULL OR expires_at > datetime('now'))
    `;
    const params = [];
    if (storeId) { query += ' AND store_id = ?'; params.push(storeId); }
    return db.prepare(query).all(...params);
}

function getStoreBoostScore(storeId) {
    const promos = getActivePromotions(storeId);
    return promos.reduce((sum, p) => sum + (p.priority_boost || 1), 0);
}

function listStorePromotions(ownerId) {
    return db.prepare(`
        SELECT * FROM seller_promotions WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at DESC
    `).all(ownerId);
}

module.exports = {
    PROMOTION_TYPES, purchasePromotion, getPromotion,
    getActivePromotions, getStoreBoostScore, listStorePromotions
};
