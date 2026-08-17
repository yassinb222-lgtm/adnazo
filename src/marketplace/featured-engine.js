/**
 * Featured Listings Engine (Phase 15.1)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../stores/seller-marketplace-schema');
const sellerPlans = require('../stores/seller-subscription-plans');

ensureSchema();

const LISTING_TYPES = {
    featured: { boostScore: 2.0, label: 'Featured' },
    sponsored: { boostScore: 3.0, label: 'Sponsored' },
    premium: { boostScore: 2.5, label: 'Premium' },
    boosted: { boostScore: 1.5, label: 'Boosted' }
};

function createFeatured({ storeId, adId, listingType = 'featured', durationDays = 7, ownerId }) {
    const type = LISTING_TYPES[listingType] || LISTING_TYPES.featured;
    const store = db.prepare('SELECT owner_id FROM stores WHERE id = ? AND deleted_at IS NULL').get(storeId);
    if (!store) throw new Error('Store not found');
    if (ownerId && store.owner_id !== ownerId) throw new Error('Forbidden');

    const slots = sellerPlans.getFeaturedSlots(store.owner_id);
    if (slots >= 0) {
        const active = db.prepare(`
            SELECT COUNT(*) AS c FROM featured_listings
            WHERE store_id = ? AND is_active = 1 AND deleted_at IS NULL
              AND (expires_at IS NULL OR expires_at > datetime('now'))
        `).get(storeId).c;
        if (active >= slots) throw new Error('Featured listing limit reached for plan');
    }

    const expiresAt = new Date(Date.now() + durationDays * 86400000).toISOString();
    const result = db.prepare(`
        INSERT INTO featured_listings (store_id, ad_id, listing_type, boost_score, expires_at)
        VALUES (?, ?, ?, ?, ?)
    `).run(storeId, adId || null, listingType, type.boostScore, expiresAt);

    return db.prepare('SELECT * FROM featured_listings WHERE id = ?').get(result.lastInsertRowid);
}

function getActiveFeatured(storeId = null) {
    let query = `
        SELECT * FROM featured_listings
        WHERE is_active = 1 AND deleted_at IS NULL
          AND (expires_at IS NULL OR expires_at > datetime('now'))
    `;
    const params = [];
    if (storeId) { query += ' AND store_id = ?'; params.push(storeId); }
    query += ' ORDER BY boost_score DESC, created_at DESC';
    return db.prepare(query).all(...params);
}

function getPremiumRanking(adIds = []) {
    const featured = getActiveFeatured();
    const scoreMap = {};
    for (const f of featured) {
        if (f.ad_id) scoreMap[f.ad_id] = (scoreMap[f.ad_id] || 0) + f.boost_score;
    }
    return adIds.slice().sort((a, b) => (scoreMap[b] || 0) - (scoreMap[a] || 0));
}

function deactivate(id, ownerId) {
    const row = db.prepare('SELECT fl.*, s.owner_id FROM featured_listings fl JOIN stores s ON s.id = fl.store_id WHERE fl.id = ?').get(id);
    if (!row) throw new Error('Featured listing not found');
    if (ownerId && row.owner_id !== ownerId) throw new Error('Forbidden');
    db.prepare('UPDATE featured_listings SET is_active = 0 WHERE id = ?').run(id);
    return db.prepare('SELECT * FROM featured_listings WHERE id = ?').get(id);
}

module.exports = {
    LISTING_TYPES,
    createFeatured,
    getActiveFeatured,
    getPremiumRanking,
    deactivate
};
