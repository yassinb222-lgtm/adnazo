/**
 * Inventory Service (Phase 15.1)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../stores/seller-marketplace-schema');

ensureSchema();

function computeStatus(quantity, threshold) {
    if (quantity <= 0) return 'out_of_stock';
    if (quantity <= threshold) return 'low_stock';
    return 'in_stock';
}

function recordHistory(inventoryId, before, after, changeType, reason, actorId) {
    db.prepare(`
        INSERT INTO inventory_history (inventory_id, change_type, quantity_before, quantity_after, delta, reason, actor_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(inventoryId, changeType, before, after, after - before, reason || null, actorId || null);
}

function createItem(storeId, data) {
    const qty = data.quantity ?? 0;
    const threshold = data.low_stock_threshold ?? 5;
    const status = computeStatus(qty, threshold);
    const result = db.prepare(`
        INSERT INTO inventory (store_id, product_id, ad_id, sku, name, quantity, low_stock_threshold, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(storeId, data.product_id || null, data.ad_id || null, data.sku || null,
        data.name, qty, threshold, status);
    const id = result.lastInsertRowid;
    recordHistory(id, 0, qty, 'create', 'Initial stock', data.actor_id);
    return getItem(id);
}

function getItem(id) {
    return db.prepare('SELECT * FROM inventory WHERE id = ? AND deleted_at IS NULL').get(id);
}

function listByStore(storeId) {
    return db.prepare(`
        SELECT * FROM inventory WHERE store_id = ? AND deleted_at IS NULL ORDER BY name
    `).all(storeId);
}

function updateQuantity(id, newQuantity, reason, actorId) {
    const item = getItem(id);
    if (!item) throw new Error('Inventory item not found');
    const before = item.quantity;
    const status = computeStatus(newQuantity, item.low_stock_threshold);
    db.prepare(`
        UPDATE inventory SET quantity = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(newQuantity, status, id);
    recordHistory(id, before, newQuantity, 'update', reason, actorId);
    return getItem(id);
}

function adjustQuantity(id, delta, reason, actorId) {
    const item = getItem(id);
    if (!item) throw new Error('Inventory item not found');
    return updateQuantity(id, Math.max(0, item.quantity + delta), reason, actorId);
}

function getLowStockAlerts(storeId) {
    return db.prepare(`
        SELECT * FROM inventory
        WHERE store_id = ? AND deleted_at IS NULL AND status IN ('low_stock', 'out_of_stock')
        ORDER BY quantity ASC
    `).all(storeId);
}

function getHistory(inventoryId, limit = 50) {
    return db.prepare(`
        SELECT * FROM inventory_history WHERE inventory_id = ? ORDER BY created_at DESC LIMIT ?
    `).all(inventoryId, limit);
}

module.exports = {
    createItem,
    getItem,
    listByStore,
    updateQuantity,
    adjustQuantity,
    getLowStockAlerts,
    getHistory,
    computeStatus
};
