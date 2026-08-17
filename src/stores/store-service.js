/**
 * Store Service (Phase 15.1)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./seller-marketplace-schema');
const sellerPlans = require('./seller-subscription-plans');
const storeReviews = require('./store-reviews');

ensureSchema();

function slugify(name) {
    return String(name).toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80) || `store-${Date.now()}`;
}

function uniqueSlug(base) {
    let slug = slugify(base);
    let n = 0;
    while (db.prepare('SELECT id FROM stores WHERE slug = ? AND deleted_at IS NULL').get(slug)) {
        n++;
        slug = `${slugify(base)}-${n}`;
    }
    return slug;
}

function createStore(ownerId, data) {
    if (!sellerPlans.canCreateStore(ownerId) && sellerPlans.getUserSellerSubscription(ownerId).plan_tier === 'Free') {
        throw new Error('Store creation requires Starter plan or higher');
    }
    const slug = data.slug ? slugify(data.slug) : uniqueSlug(data.name);
    if (db.prepare('SELECT id FROM stores WHERE slug = ? AND deleted_at IS NULL').get(slug)) {
        throw new Error('Store slug already taken');
    }

    const result = db.prepare(`
        INSERT INTO stores (owner_id, name, slug, description, logo_url, banner_url, brand_color, categories, is_verified)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        ownerId, data.name, slug, data.description || null,
        data.logo_url || null, data.banner_url || null,
        data.brand_color || '#635BFF',
        data.categories ? JSON.stringify(data.categories) : null,
        data.is_verified ? 1 : 0
    );

    return getStoreById(result.lastInsertRowid);
}

function updateStore(storeId, ownerId, data) {
    const store = getStoreById(storeId);
    if (!store) throw new Error('Store not found');
    if (store.owner_id !== ownerId) throw new Error('Forbidden');

    db.prepare(`
        UPDATE stores SET
            name = COALESCE(?, name),
            description = COALESCE(?, description),
            logo_url = COALESCE(?, logo_url),
            banner_url = COALESCE(?, banner_url),
            brand_color = COALESCE(?, brand_color),
            categories = COALESCE(?, categories),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND deleted_at IS NULL
    `).run(
        data.name ?? null, data.description ?? null,
        data.logo_url ?? null, data.banner_url ?? null,
        data.brand_color ?? null,
        data.categories ? JSON.stringify(data.categories) : null,
        storeId
    );
    return getStoreById(storeId);
}

function getStoreById(id) {
    const store = db.prepare('SELECT * FROM stores WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!store) return null;
    return enrichStore(store);
}

function getStoreBySlug(slug) {
    const store = db.prepare('SELECT * FROM stores WHERE slug = ? AND deleted_at IS NULL').get(slug);
    if (!store) return null;
    db.prepare('UPDATE stores SET view_count = view_count + 1 WHERE id = ?').run(store.id);
    return enrichStore({ ...store, view_count: store.view_count + 1 });
}

function enrichStore(store) {
    const categories = db.prepare(`
        SELECT * FROM store_categories WHERE store_id = ? AND deleted_at IS NULL ORDER BY sort_order
    `).all(store.id);
    let reputation = null;
    try {
        reputation = storeReviews.getStoreReputation(store.id);
    } catch (_) {}
    const sub = sellerPlans.getUserSellerSubscription(store.owner_id);
    return {
        ...store,
        url: `/store/${store.slug}`,
        categories: categories.length ? categories : (store.categories ? JSON.parse(store.categories) : []),
        verification_badge: store.is_verified ? (store.verification_badge || 'Verified Store') : null,
        trust_level: reputation?.trust_level || 'New',
        trust_score: reputation?.trust_score || 50,
        rating: reputation?.rating || 0,
        review_count: reputation?.review_count || 0,
        plan_tier: sub.plan_tier
    };
}

function listStores({ limit = 50, offset = 0, ownerId = null } = {}) {
    let query = 'SELECT * FROM stores WHERE deleted_at IS NULL AND status = ?';
    const params = ['active'];
    if (ownerId) { query += ' AND owner_id = ?'; params.push(ownerId); }
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    return db.prepare(query).all(...params).map(enrichStore);
}

function addCategory(storeId, ownerId, name) {
    const store = getStoreById(storeId);
    if (!store || store.owner_id !== ownerId) throw new Error('Forbidden');
    const slug = slugify(name);
    const result = db.prepare(`
        INSERT INTO store_categories (store_id, name, slug) VALUES (?, ?, ?)
    `).run(storeId, name, slug);
    return db.prepare('SELECT * FROM store_categories WHERE id = ?').get(result.lastInsertRowid);
}

function setVerificationBadge(storeId, badge = 'Verified Store') {
    db.prepare(`
        UPDATE stores SET is_verified = 1, verification_badge = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(badge, storeId);
    return getStoreById(storeId);
}

module.exports = {
    createStore,
    updateStore,
    getStoreById,
    getStoreBySlug,
    listStores,
    addCategory,
    setVerificationBadge,
    slugify,
    uniqueSlug
};
