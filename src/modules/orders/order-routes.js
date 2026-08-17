/**
 * Order Routes — Buyer Dashboard (Phase 15.2)
 */
const { Router } = require('express');
const { auth } = require('../../middleware/legacy-auth');
const cartService = require('../../commerce/cart-service');
const checkoutService = require('../../commerce/checkout-service');
const orderService = require('../../orders/order-service');
const vendorFulfillment = require('../../orders/vendor-fulfillment');
const shippingService = require('../../shipping/shipping-service');
const invoiceService = require('../../invoices/invoice-service');

const router = Router();

router.get('/cart', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        res.json({ success: true, cart: cartService.getCart(cart.id) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/cart/items', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        const item = cartService.addItem(cart.id, { ...req.body, userId: req.user.id });
        res.status(201).json({ success: true, item, cart: cartService.getCart(cart.id) });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.put('/cart/items/:itemId', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        const item = cartService.updateQuantity(cart.id, parseInt(req.params.itemId, 10), req.body.quantity, req.user.id);
        res.json({ success: true, item, cart: cartService.getCart(cart.id) });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.delete('/cart/items/:itemId', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        const updated = cartService.removeItem(cart.id, parseInt(req.params.itemId, 10), req.user.id);
        res.json({ success: true, cart: updated });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/cart/merge', auth, (req, res) => {
    try {
        const cart = cartService.mergeGuestCart(req.body.guest_session_id, req.user.id);
        res.json({ success: true, cart });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/checkout/validate', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        const summary = checkoutService.validateCheckout(cart.id, req.body);
        res.json({ success: true, checkout: summary });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/orders/:id/pay/verify', auth, async (req, res) => {
    try {
        checkoutService.assertNoClientCompletion(req.body || {});
        const order = await orderService.confirmOrderPayment(parseInt(req.params.id, 10), req.user.id);
        res.json({ success: true, order });
    } catch (err) {
        const code = err.message === 'Forbidden' ? 403 : err.message === 'Order not found' ? 404 : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.get('/orders', auth, (req, res) => {
    try {
        const orders = orderService.listOrders(req.user.id, {
            limit: parseInt(req.query.limit, 10) || 50,
            offset: parseInt(req.query.offset, 10) || 0,
            status: req.query.status || null
        });
        res.json({ success: true, orders });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/orders/:id', auth, (req, res) => {
    try {
        const order = orderService.getOrder(parseInt(req.params.id, 10));
        if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
        if (order.user_id !== req.user.id) return res.status(403).json({ success: false, error: 'Forbidden' });
        const shipments = shippingService.getShipmentsForOrder(order.id);
        res.json({ success: true, order: { ...order, shipments } });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/orders', auth, (req, res) => {
    try {
        const cart = cartService.getOrCreateCart({ userId: req.user.id });
        const order = orderService.createOrder(req.user.id, cart.id, req.body);
        res.status(201).json({ success: true, order });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.put('/orders/:id/cancel', auth, (req, res) => {
    try {
        const order = orderService.cancelOrder(parseInt(req.params.id, 10), req.user.id);
        res.json({ success: true, order });
    } catch (err) {
        const code = err.message === 'Forbidden' ? 403 : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.get('/orders/:id/invoice', auth, (req, res) => {
    try {
        const order = orderService.getOrder(parseInt(req.params.id, 10));
        if (!order || order.user_id !== req.user.id) {
            return res.status(403).json({ success: false, error: 'Forbidden' });
        }
        const invoice = invoiceService.getInvoiceByOrder(order.id);
        res.json({ success: true, invoice });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/orders/:id/fulfill/accept', auth, (req, res) => {
    try {
        const order = vendorFulfillment.acceptOrder(parseInt(req.params.id, 10), req.user.id);
        res.json({ success: true, order });
    } catch (err) {
        res.status(err.message === 'Forbidden' ? 403 : 400).json({ success: false, error: err.message });
    }
});

router.post('/orders/:id/fulfill/ship', auth, (req, res) => {
    try {
        const order = vendorFulfillment.markShipped(parseInt(req.params.id, 10), req.user.id, req.body.tracking_number);
        res.json({ success: true, order });
    } catch (err) {
        res.status(err.message === 'Forbidden' ? 403 : 400).json({ success: false, error: err.message });
    }
});

router.get('/shipping/methods', (req, res) => {
    res.json({ success: true, methods: shippingService.getMethods() });
});

router.get('/shipping/track/:trackingNumber', (req, res) => {
    const shipment = shippingService.trackByNumber(req.params.trackingNumber);
    if (!shipment) return res.status(404).json({ success: false, error: 'Not found' });
    res.json({ success: true, shipment });
});

module.exports = router;
