/**
 * Order Service (Phase 15.2)
 * D2 Step 5: orders start Pending; Paid only after provider confirmation.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../commerce/commerce-platform-schema');
const cartService = require('../commerce/cart-service');
const checkoutService = require('../commerce/checkout-service');
const invoiceService = require('../invoices/invoice-service');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const ORDER_STATES = ['Pending', 'Paid', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Refunded'];
const VALID_TRANSITIONS = {
    Pending: ['Paid', 'Cancelled'],
    Paid: ['Processing', 'Cancelled', 'Refunded'],
    Processing: ['Shipped', 'Cancelled'],
    Shipped: ['Delivered'],
    Delivered: ['Refunded'],
    Cancelled: [],
    Refunded: []
};

function generateOrderNumber() {
    return `ADN-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function createOrder(userId, cartId, options = {}) {
    checkoutService.assertNoClientCompletion(options);
    const cart = cartService.getCart(cartId);
    if (!cart || cart.items.length === 0) throw new Error('Cart is empty');
    if (cart.user_id && Number(cart.user_id) !== Number(userId)) {
        throw new Error('Forbidden');
    }

    const summary = checkoutService.validateCheckout(cartId, options);
    const payment = checkoutService.initiateCommercePayment(userId, summary.total, {
        cart_id: cartId,
        coupon: summary.coupon_code,
        currency: options.currency || 'MAD',
        provider: options.provider || 'stripe',
        ...options
    });

    const orderNumber = generateOrderNumber();
    const storeIds = [...new Set(cart.items.map(i => i.store_id).filter(Boolean))];
    const primaryStoreId = storeIds[0] || null;

    const result = db.prepare(`
        INSERT INTO orders (order_number, user_id, store_id, status, payment_status, subtotal, tax_amount,
            shipping_amount, discount_amount, total_amount, coupon_code, shipping_address, payment_id)
        VALUES (?, ?, ?, 'Pending', 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        orderNumber, userId, primaryStoreId, summary.subtotal, summary.tax,
        summary.shipping, summary.discount, summary.total,
        summary.coupon_code, options.shipping_address || null, payment.transaction_id
    );
    const orderId = result.lastInsertRowid;

    const insertItem = db.prepare(`
        INSERT INTO order_items (order_id, store_id, product_id, ad_id, inventory_id, name, quantity, unit_price, line_total, vendor_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of cart.items) {
        const vendorId = item.store_id ? db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(item.store_id)?.owner_id : null;
        insertItem.run(
            orderId, item.store_id, item.product_id, item.ad_id, item.inventory_id,
            item.name, item.quantity, item.unit_price, item.unit_price * item.quantity, vendorId
        );
    }

    db.prepare(`UPDATE carts SET status = 'checked_out', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(cartId);
    for (const item of cart.items) {
        db.prepare('UPDATE cart_items SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').run(item.id);
    }

    eventTracker.trackOrderCreated(orderId, userId, { order_number: orderNumber, total: summary.total, pending: true });

    return getOrder(orderId);
}

async function confirmOrderPayment(orderId, userId) {
    const order = getOrder(orderId);
    if (!order) throw new Error('Order not found');
    if (Number(order.user_id) !== Number(userId)) throw new Error('Forbidden');

    if (order.status === 'Paid' && order.payment_status === 'paid') {
        return { ...order, success: true, already_confirmed: true };
    }
    if (order.status !== 'Pending') {
        throw new Error(`Order cannot be paid in status: ${order.status}`);
    }
    if (!order.payment_id) throw new Error('No payment reference on order');

    const verifyResult = await checkoutService.confirmCommercePayment(userId, order.payment_id);
    if (!verifyResult.success || verifyResult.status !== 'completed') {
        return { order, payment: verifyResult, success: false };
    }

    const update = db.prepare(`
        UPDATE orders SET status = 'Paid', payment_status = 'paid', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'Pending'
    `).run(orderId, userId);

    if (update.changes === 0) {
        const current = getOrder(orderId);
        if (current && current.status === 'Paid') {
            return { ...current, success: true, already_confirmed: true };
        }
        throw new Error('Order payment confirmation failed');
    }

    if (order.coupon_code) {
        db.prepare('UPDATE coupons SET use_count = use_count + 1 WHERE code = ?').run(order.coupon_code);
    }

    if (!order.invoice) {
        invoiceService.generateInvoice(orderId);
    }

    eventTracker.trackCheckoutComplete(null, userId, { total: order.total_amount, payment_id: order.payment_id });
    eventTracker.trackRevenue(orderId, userId, order.total_amount);

    return { ...getOrder(orderId), success: true, status: 'Paid' };
}

function getOrder(orderId) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND deleted_at IS NULL').get(orderId);
    if (!order) return null;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? AND deleted_at IS NULL').all(orderId);
    const invoice = db.prepare('SELECT * FROM invoices WHERE order_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 1').get(orderId);
    return { ...order, items, invoice };
}

function listOrders(userId, { limit = 50, offset = 0, status = null } = {}) {
    let query = 'SELECT * FROM orders WHERE user_id = ? AND deleted_at IS NULL';
    const params = [userId];
    if (status) { query += ' AND status = ?'; params.push(status); }
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    return db.prepare(query).all(...params).map(o => ({ ...o, items: db.prepare('SELECT * FROM order_items WHERE order_id = ? AND deleted_at IS NULL').all(o.id) }));
}

function transitionOrder(orderId, newStatus, actorId = null) {
    const order = getOrder(orderId);
    if (!order) throw new Error('Order not found');
    const allowed = VALID_TRANSITIONS[order.status] || [];
    if (!allowed.includes(newStatus)) {
        throw new Error(`Cannot transition from ${order.status} to ${newStatus}`);
    }
    db.prepare(`UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(newStatus, orderId);
    eventTracker.trackOrderStatusChange(orderId, actorId, { from: order.status, to: newStatus });
    if (newStatus === 'Cancelled') eventTracker.trackOrderCancelled(orderId, actorId);
    if (newStatus === 'Refunded') eventTracker.trackOrderRefunded(orderId, actorId);
    return getOrder(orderId);
}

function cancelOrder(orderId, userId) {
    const order = getOrder(orderId);
    if (!order) throw new Error('Order not found');
    if (order.user_id !== userId) throw new Error('Forbidden');
    if (!['Pending', 'Paid', 'Processing'].includes(order.status)) {
        throw new Error('Order cannot be cancelled in current state');
    }
    return transitionOrder(orderId, 'Cancelled', userId);
}

module.exports = {
    ORDER_STATES, VALID_TRANSITIONS,
    createOrder, confirmOrderPayment, getOrder, listOrders, transitionOrder, cancelOrder, generateOrderNumber
};
