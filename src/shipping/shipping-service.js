/**
 * Shipping Service (Phase 15.2)
 * Architecture layer — methods, tracking, estimates, events.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../commerce/commerce-platform-schema');

ensureSchema();

const SHIPPING_METHODS = {
    standard: { label: 'Standard Shipping', cost: 25, days: '3-5' },
    express: { label: 'Express Shipping', cost: 50, days: '1-2' },
    international: { label: 'International', cost: 150, days: '7-14' }
};

function getMethods() {
    return Object.entries(SHIPPING_METHODS).map(([key, m]) => ({ id: key, ...m }));
}

function estimateDelivery(method = 'standard') {
    const info = SHIPPING_METHODS[method] || SHIPPING_METHODS.standard;
    const days = parseInt(info.days.split('-')[1] || info.days, 10) || 5;
    const eta = new Date(Date.now() + days * 86400000);
    return { method, estimated_days: info.days, estimated_delivery: eta.toISOString() };
}

function generateTrackingNumber() {
    return `ADN-TRK-${Date.now().toString(36).toUpperCase()}`;
}

function createShipment(orderId, data = {}) {
    const estimate = estimateDelivery(data.method || 'standard');
    const result = db.prepare(`
        INSERT INTO shipments (order_id, store_id, carrier, method, tracking_number, estimated_delivery, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `).run(
        orderId, data.store_id || null, data.carrier || 'Adnazo Logistics',
        data.method || 'standard', data.tracking_number || null, estimate.estimated_delivery
    );
    const shipmentId = result.lastInsertRowid;
    recordEvent(shipmentId, 'created', 'Shipment created');
    return db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
}

function markShipped(shipmentId, trackingNumber = null) {
    const tracking = trackingNumber || generateTrackingNumber();
    db.prepare(`
        UPDATE shipments SET status = 'shipped', tracking_number = ?, shipped_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(tracking, shipmentId);
    recordEvent(shipmentId, 'shipped', `Shipped — tracking ${tracking}`);
    return db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
}

function markDelivered(shipmentId) {
    db.prepare(`
        UPDATE shipments SET status = 'delivered', delivered_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(shipmentId);
    recordEvent(shipmentId, 'delivered', 'Package delivered');
    return db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
}

function recordEvent(shipmentId, eventType, description, location = null) {
    db.prepare(`
        INSERT INTO shipping_events (shipment_id, event_type, description, location) VALUES (?, ?, ?, ?)
    `).run(shipmentId, eventType, description, location);
}

function getShipment(shipmentId) {
    const shipment = db.prepare('SELECT * FROM shipments WHERE id = ? AND deleted_at IS NULL').get(shipmentId);
    if (!shipment) return null;
    const events = db.prepare(`
        SELECT * FROM shipping_events WHERE shipment_id = ? ORDER BY created_at ASC
    `).all(shipmentId);
    return { ...shipment, events };
}

function getShipmentsForOrder(orderId) {
    return db.prepare(`
        SELECT * FROM shipments WHERE order_id = ? AND deleted_at IS NULL ORDER BY created_at
    `).all(orderId).map(s => getShipment(s.id));
}

function trackByNumber(trackingNumber) {
    const shipment = db.prepare(`
        SELECT * FROM shipments WHERE tracking_number = ? AND deleted_at IS NULL
    `).get(trackingNumber);
    return shipment ? getShipment(shipment.id) : null;
}

module.exports = {
    SHIPPING_METHODS, getMethods, estimateDelivery, createShipment,
    markShipped, markDelivered, recordEvent, getShipment, getShipmentsForOrder,
    trackByNumber, generateTrackingNumber
};
