/**
 * Cart Service (Phase 15.2)
 * Multi-vendor cart with guest merge support.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./commerce-platform-schema');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

function getOrCreateCart({ userId = null, guestSessionId = null }) {
    if (userId) {
        let cart = db.prepare(`
            SELECT * FROM carts WHERE user_id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1
        `).get(userId);
        if (!cart) {
            const r = db.prepare(`INSERT INTO carts (user_id, status) VALUES (?, 'active')`).run(userId);
            cart = db.prepare('SELECT * FROM carts WHERE id = ?').get(r.lastInsertRowid);
        }
        return cart;
    }
    if (guestSessionId) {
        let cart = db.prepare(`
            SELECT * FROM carts WHERE guest_session_id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1
        `).get(guestSessionId);
        if (!cart) {
            const r = db.prepare(`INSERT INTO carts (guest_session_id, status) VALUES (?, 'active')`).run(guestSessionId);
            cart = db.prepare('SELECT * FROM carts WHERE id = ?').get(r.lastInsertRowid);
        }
        return cart;
    }
    throw new Error('userId or guestSessionId required');
}

function enrichCart(cart) {
    const items = db.prepare(`
        SELECT * FROM cart_items WHERE cart_id = ? AND deleted_at IS NULL ORDER BY store_id, id
    `).all(cart.id);
    const byVendor = {};
    for (const item of items) {
        const key = item.store_id || 'unknown';
        if (!byVendor[key]) byVendor[key] = [];
        byVendor[key].push(item);
    }
    const subtotal = items.reduce((s, i) => s + (i.unit_price * i.quantity), 0);
    return { ...cart, items, vendors: byVendor, item_count: items.length, subtotal };
}

function getCart(cartId) {
    const cart = db.prepare('SELECT * FROM carts WHERE id = ? AND deleted_at IS NULL').get(cartId);
    return cart ? enrichCart(cart) : null;
}

function addItem(cartId, data) {
    const existing = db.prepare(`
        SELECT * FROM cart_items WHERE cart_id = ? AND store_id = ? AND product_id = ? AND ad_id = ?
          AND deleted_at IS NULL
    `).get(cartId, data.store_id || null, data.product_id || null, data.ad_id || null);

    if (existing) {
        db.prepare(`
            UPDATE cart_items SET quantity = quantity + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
        `).run(data.quantity || 1, existing.id);
        eventTracker.trackCartAdd(cartId, data.userId, { item_id: existing.id, action: 'update_qty' });
        return db.prepare('SELECT * FROM cart_items WHERE id = ?').get(existing.id);
    }

    const r = db.prepare(`
        INSERT INTO cart_items (cart_id, store_id, product_id, ad_id, inventory_id, name, unit_price, quantity)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        cartId, data.store_id || null, data.product_id || null, data.ad_id || null,
        data.inventory_id || null, data.name || 'Item', data.unit_price || 0, data.quantity || 1
    );
    eventTracker.trackCartAdd(cartId, data.userId, { item_id: r.lastInsertRowid });
    return db.prepare('SELECT * FROM cart_items WHERE id = ?').get(r.lastInsertRowid);
}

function removeItem(cartId, itemId, userId = null) {
    const item = db.prepare('SELECT * FROM cart_items WHERE id = ? AND cart_id = ? AND deleted_at IS NULL').get(itemId, cartId);
    if (!item) throw new Error('Cart item not found');
    db.prepare('UPDATE cart_items SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(itemId);
    eventTracker.trackCartRemove(cartId, userId, { item_id: itemId });
    return getCart(cartId);
}

function updateQuantity(cartId, itemId, quantity, userId = null) {
    if (quantity <= 0) return removeItem(cartId, itemId, userId);
    const item = db.prepare('SELECT * FROM cart_items WHERE id = ? AND cart_id = ? AND deleted_at IS NULL').get(itemId, cartId);
    if (!item) throw new Error('Cart item not found');
    db.prepare('UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(quantity, itemId);
    db.prepare('UPDATE carts SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(cartId);
    return db.prepare('SELECT * FROM cart_items WHERE id = ?').get(itemId);
}

function saveCart(cartId) {
    db.prepare('UPDATE carts SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(cartId);
    return getCart(cartId);
}

function mergeGuestCart(guestSessionId, userId) {
    const guestCart = db.prepare(`
        SELECT * FROM carts WHERE guest_session_id = ? AND status = 'active' AND deleted_at IS NULL
    `).get(guestSessionId);
    if (!guestCart) return getOrCreateCart({ userId });

    const userCart = getOrCreateCart({ userId });
    const guestItems = db.prepare(`
        SELECT * FROM cart_items WHERE cart_id = ? AND deleted_at IS NULL
    `).all(guestCart.id);

    for (const item of guestItems) {
        addItem(userCart.id, {
            store_id: item.store_id, product_id: item.product_id, ad_id: item.ad_id,
            inventory_id: item.inventory_id, name: item.name, unit_price: item.unit_price,
            quantity: item.quantity, userId
        });
        db.prepare('UPDATE cart_items SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(item.id);
    }
    db.prepare(`UPDATE carts SET status = 'merged', deleted_at = CURRENT_TIMESTAMP WHERE id = ?`).run(guestCart.id);
    eventTracker.trackCartMerge(userCart.id, userId, { guest_session: guestSessionId });
    return getCart(userCart.id);
}

module.exports = {
    getOrCreateCart, getCart, addItem, removeItem, updateQuantity, saveCart, mergeGuestCart, enrichCart
};
