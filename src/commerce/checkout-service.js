/**
 * Checkout Service (Phase 15.2)
 * Validation, tax, shipping, coupons, payment integration.
 * D2 Step 5: provider-confirmed payment required before financial completion.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./commerce-platform-schema');
const cartService = require('./cart-service');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const TAX_RATE = 0.20;
const SHIPPING_RATES = { standard: 25, express: 50, international: 150 };
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured']);

function getEnterprisePaymentService() {
    return require('../../enterprise-payment-service');
}

function assertNoClientCompletion(params = {}) {
    for (const field of ['status', 'payment_status', 'paymentStatus']) {
        if (params[field] != null && BLOCKED_CLIENT_STATUSES.has(String(params[field]).toLowerCase())) {
            throw new Error(`Client cannot set ${field} to a completed state`);
        }
    }
    for (const flag of ['success', 'completed', 'paid', 'verified']) {
        if (params[flag] === true) {
            throw new Error('Client cannot force payment success');
        }
    }
}

function validateCoupon(code, subtotal, storeId = null) {
    const coupon = db.prepare(`
        SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND deleted_at IS NULL
    `).get(code);
    if (!coupon) return { valid: false, error: 'Invalid coupon' };
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
        return { valid: false, error: 'Coupon expired' };
    }
    if (coupon.min_order_amount && subtotal < coupon.min_order_amount) {
        return { valid: false, error: 'Minimum order not met' };
    }
    if (coupon.max_uses >= 0 && coupon.use_count >= coupon.max_uses) {
        return { valid: false, error: 'Coupon usage limit reached' };
    }
    if (coupon.store_id && storeId && coupon.store_id !== storeId) {
        return { valid: false, error: 'Coupon not valid for this store' };
    }
    return { valid: true, coupon };
}

function calculateDiscount(coupon, subtotal) {
    if (coupon.discount_type === 'fixed') return Math.min(coupon.discount_value, subtotal);
    return Math.round(subtotal * (coupon.discount_value / 100) * 100) / 100;
}

function calculateTax(taxableAmount) {
    return Math.round(taxableAmount * TAX_RATE * 100) / 100;
}

function calculateShipping(method = 'standard') {
    return SHIPPING_RATES[method] || SHIPPING_RATES.standard;
}

function validateCheckout(cartId, options = {}) {
    const cart = cartService.getCart(cartId);
    if (!cart || cart.items.length === 0) throw new Error('Cart is empty');

    const subtotal = cart.subtotal;
    let discount = 0;
    let coupon = null;
    if (options.coupon_code) {
        const result = validateCoupon(options.coupon_code, subtotal);
        if (!result.valid) throw new Error(result.error);
        coupon = result.coupon;
        discount = calculateDiscount(coupon, subtotal);
    }

    const afterDiscount = subtotal - discount;
    const tax = calculateTax(afterDiscount);
    const shipping = calculateShipping(options.shipping_method || 'standard');
    const total = Math.round((afterDiscount + tax + shipping) * 100) / 100;

    return {
        cart_id: cartId,
        subtotal,
        discount,
        tax,
        shipping,
        total,
        coupon_code: coupon?.code || null,
        shipping_method: options.shipping_method || 'standard',
        item_count: cart.item_count,
        vendors: Object.keys(cart.vendors).length
    };
}

function initiateCommercePayment(userId, amount, metadata = {}) {
    assertNoClientCompletion(metadata);
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    const enterprisePaymentService = getEnterprisePaymentService();
    const payment = enterprisePaymentService.createPayment({
        userId,
        amount,
        currency: metadata.currency || 'MAD',
        provider: metadata.provider || 'stripe',
        paymentMethod: 'commerce',
        metadata: { ...metadata, type: 'commerce_checkout' }
    });
    return {
        success: false,
        status: 'pending',
        payment_id: payment.transaction_id,
        transaction_id: payment.transaction_id,
        enterprise_payment_id: payment.id,
        amount: payment.amount,
        requires_verification: true
    };
}

async function confirmCommercePayment(userId, transactionId) {
    const enterprisePaymentService = getEnterprisePaymentService();
    return enterprisePaymentService.verifyPayment(userId, transactionId);
}

function processPayment(userId, amount, metadata = {}) {
    throw new Error(
        'Direct processPayment() is disabled (D2 Step 5). Use initiateCommercePayment() and confirmCommercePayment() with provider verification.'
    );
}

function checkout(cartId, userId, options = {}) {
    const summary = validateCheckout(cartId, options);
    eventTracker.trackCheckoutStart(cartId, userId, summary);

    const payment = initiateCommercePayment(userId, summary.total, {
        cart_id: cartId,
        coupon: summary.coupon_code,
        currency: options.currency || 'MAD',
        provider: options.provider || 'stripe',
        ...options
    });

    return { ...summary, payment, requires_verification: true };
}

module.exports = {
    validateCheckout,
    checkout,
    validateCoupon,
    calculateTax,
    calculateShipping,
    calculateDiscount,
    initiateCommercePayment,
    confirmCommercePayment,
    processPayment,
    assertNoClientCompletion,
    TAX_RATE,
    SHIPPING_RATES
};
