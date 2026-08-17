/**
 * Vendor Fulfillment (Phase 15.2)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../commerce/commerce-platform-schema');
const orderService = require('./order-service');
const shippingService = require('../shipping/shipping-service');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

function verifyVendorAccess(orderId, vendorId) {
    const items = db.prepare(`
        SELECT * FROM order_items WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).all(orderId, vendorId);
    if (!items.length) throw new Error('Forbidden');
    return items;
}

function acceptOrder(orderId, vendorId) {
    verifyVendorAccess(orderId, vendorId);
    const order = orderService.getOrder(orderId);
    if (order.status === 'Paid') {
        orderService.transitionOrder(orderId, 'Processing', vendorId);
    }
    db.prepare(`
        UPDATE order_items SET fulfillment_status = 'accepted'
        WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).run(orderId, vendorId);
    eventTracker.trackFulfillmentEvent(orderId, vendorId, { action: 'accept' });
    return orderService.getOrder(orderId);
}

function rejectOrder(orderId, vendorId, reason = '') {
    verifyVendorAccess(orderId, vendorId);
    db.prepare(`
        UPDATE order_items SET fulfillment_status = 'rejected'
        WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).run(orderId, vendorId);
    eventTracker.trackFulfillmentEvent(orderId, vendorId, { action: 'reject', reason });
    return orderService.getOrder(orderId);
}

function prepareShipment(orderId, vendorId, { method = 'standard', carrier = 'Adnazo Logistics' } = {}) {
    verifyVendorAccess(orderId, vendorId);
    const order = orderService.getOrder(orderId);
    const storeId = order.items.find(i => i.vendor_id === vendorId)?.store_id;
    const shipment = shippingService.createShipment(orderId, {
        store_id: storeId, method, carrier, vendor_id: vendorId
    });
    db.prepare(`
        UPDATE order_items SET fulfillment_status = 'preparing'
        WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).run(orderId, vendorId);
    eventTracker.trackFulfillmentEvent(orderId, vendorId, { action: 'prepare', shipment_id: shipment.id });
    return shipment;
}

function markShipped(orderId, vendorId, trackingNumber) {
    verifyVendorAccess(orderId, vendorId);
    const shipment = db.prepare(`
        SELECT * FROM shipments WHERE order_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1
    `).get(orderId);
    if (shipment) shippingService.markShipped(shipment.id, trackingNumber);
    db.prepare(`
        UPDATE order_items SET fulfillment_status = 'shipped'
        WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).run(orderId, vendorId);
    if (orderService.getOrder(orderId).status === 'Processing') {
        orderService.transitionOrder(orderId, 'Shipped', vendorId);
    }
    eventTracker.trackFulfillmentEvent(orderId, vendorId, { action: 'shipped', tracking: trackingNumber });
    return orderService.getOrder(orderId);
}

function markDelivered(orderId, vendorId) {
    verifyVendorAccess(orderId, vendorId);
    const shipment = db.prepare(`
        SELECT * FROM shipments WHERE order_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1
    `).get(orderId);
    if (shipment) shippingService.markDelivered(shipment.id);
    db.prepare(`
        UPDATE order_items SET fulfillment_status = 'delivered'
        WHERE order_id = ? AND vendor_id = ? AND deleted_at IS NULL
    `).run(orderId, vendorId);
    const allDelivered = db.prepare(`
        SELECT COUNT(*) AS pending FROM order_items
        WHERE order_id = ? AND deleted_at IS NULL AND fulfillment_status != 'delivered'
    `).get(orderId).pending === 0;
    if (allDelivered) orderService.transitionOrder(orderId, 'Delivered', vendorId);
    eventTracker.trackFulfillmentEvent(orderId, vendorId, { action: 'delivered' });
    return orderService.getOrder(orderId);
}

module.exports = { acceptOrder, rejectOrder, prepareShipment, markShipped, markDelivered, verifyVendorAccess };
