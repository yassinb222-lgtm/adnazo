const { db } = require("./db");

const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured']);
const BLOCKED_ORDER_STATUSES = new Set(['paid', 'completed', 'success', 'succeeded']);
const PLATFORM_FEE_PERCENT = 10;

function ensureMarketplaceSettlementSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS marketplace_revenue_shares (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            vendor_id INTEGER,
            product_id INTEGER,
            product_price REAL,
            platform_fee REAL,
            vendor_earnings REAL,
            fee_percentage REAL DEFAULT 10,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_marketplace_revenue_shares_order_id
            ON marketplace_revenue_shares(order_id);
    `);
}

ensureMarketplaceSettlementSchema();

function getEnterprisePaymentService() {
    return require('./enterprise-payment-service');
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

function resolveAuthenticatedUserId(reqUserId, body = {}) {
    const clientId = body.user_id ?? body.userId ?? body.buyer_id ?? body.account_id ?? body.accountId;
    if (clientId != null && Number(clientId) !== Number(reqUserId)) {
        throw new Error('Client user identity cannot override authenticated user');
    }
    return reqUserId;
}

function calculateCartTotal(userId) {
    const items = getCart(userId);
    if (!items.length) throw new Error('Cart is empty');
    return items.reduce((sum, item) => {
        const unitPrice = Number(item.variant_price ?? item.product_price ?? 0);
        const qty = Number(item.quantity || 1);
        return sum + unitPrice * qty;
    }, 0);
}

function copyCartItemsToOrder(orderId, userId) {
    const cart = getOrCreateCart(userId);
    const items = db.prepare(`
        SELECT ci.*, p.price AS product_price, pv.price AS variant_price
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        LEFT JOIN product_variants pv ON pv.id = ci.variant_id
        WHERE ci.cart_id = ?
    `).all(cart.id);
    const insert = db.prepare(`
        INSERT INTO order_items (order_id, product_id, variant_id, quantity, price)
        VALUES (?, ?, ?, ?, ?)
    `);
    for (const item of items) {
        const price = Number(item.variant_price ?? item.product_price ?? 0);
        insert.run(orderId, item.product_id, item.variant_id, item.quantity || 1, price);
    }
    db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cart.id);
}

function recordMarketplaceSettlement(order) {
    const existing = db.prepare(
        `SELECT COUNT(*) AS c FROM marketplace_revenue_shares WHERE order_id = ?`
    ).get(order.id).c;
    if (existing > 0) return;

    const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(order.id);
    for (const item of items) {
        const lineTotal = Number(item.price || item.unit_price || 0) * Number(item.quantity || 1);
        if (lineTotal <= 0) continue;
        const platformFee = Math.round(lineTotal * (PLATFORM_FEE_PERCENT / 100) * 100) / 100;
        const vendorEarnings = Math.round((lineTotal - platformFee) * 100) / 100;
        db.prepare(`
            INSERT INTO marketplace_revenue_shares
            (order_id, vendor_id, product_id, product_price, platform_fee, vendor_earnings, fee_percentage)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(order.id, order.user_id, item.product_id, lineTotal, platformFee, vendorEarnings, PLATFORM_FEE_PERCENT);
    }
}

// ===== Vendor Stores =====

function createVendorStore(ownerId, storeName, logoUrl, bannerUrl, description, country, city) {
    return db.prepare(`
        INSERT INTO vendor_stores
        (
            owner_id, store_name, logo_url, banner_url,
            description, country, city
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(ownerId, storeName, logoUrl || null, bannerUrl || null, description || null, country || null, city || null);
}

function getVendorStores(ownerId) {
    if (ownerId) {
        return db.prepare(`SELECT * FROM vendor_stores WHERE owner_id = ? ORDER BY created_at DESC`).all(ownerId);
    }
    return db.prepare(`SELECT * FROM vendor_stores ORDER BY created_at DESC`).all();
}

// ===== Product Variants =====

function createProductVariant(productId, variantName, variantValue, stock, price) {
    return db.prepare(`
        INSERT INTO product_variants
        (product_id, variant_name, variant_value, stock, price)
        VALUES (?, ?, ?, ?, ?)
    `).run(productId, variantName || null, variantValue || null, stock || 0, price || 0);
}

function getProductVariants(productId) {
    return db.prepare(`SELECT * FROM product_variants WHERE product_id = ? ORDER BY id`).all(productId);
}

// ===== Product Inventory =====

function updateInventory(productId, variantId, quantity, lowStockThreshold) {
    return db.prepare(`
        INSERT INTO product_inventory
        (product_id, variant_id, quantity, low_stock_threshold)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(product_id, variant_id) DO UPDATE SET
            quantity = excluded.quantity,
            low_stock_threshold = excluded.low_stock_threshold
    `).run(productId, variantId || null, quantity || 0, lowStockThreshold || 5);
}

function getInventory(productId) {
    return db.prepare(`SELECT * FROM product_inventory WHERE product_id = ?`).all(productId);
}

// ===== Shopping Cart =====

function getOrCreateCart(userId) {
    let cart = db.prepare(`SELECT * FROM carts WHERE user_id = ? ORDER BY id DESC LIMIT 1`).get(userId);
    if (!cart) {
        const result = db.prepare(`INSERT INTO carts (user_id) VALUES (?)`).run(userId);
        cart = { id: result.lastInsertRowid, user_id: userId };
    }
    return cart;
}

function addToCart(userId, productId, variantId, quantity) {
    const cart = getOrCreateCart(userId);

    return db.prepare(`
        INSERT INTO cart_items
        (cart_id, product_id, variant_id, quantity)
        VALUES (?, ?, ?, ?)
    `).run(
        cart.id,
        productId,
        variantId,
        quantity
    );
}

function getCart(userId) {
    const cart = getOrCreateCart(userId);
    return db.prepare(`
        SELECT ci.*, p.name AS product_name, p.image_url, p.price AS product_price,
               pv.variant_name, pv.variant_value, pv.price AS variant_price
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        LEFT JOIN product_variants pv ON pv.id = ci.variant_id
        WHERE ci.cart_id = ?
        ORDER BY ci.created_at DESC
    `).all(cart.id);
}

function removeFromCart(userId, cartItemId) {
    const cart = getOrCreateCart(userId);
    return db.prepare(`DELETE FROM cart_items WHERE id = ? AND cart_id = ?`).run(cartItemId, cart.id);
}

// ===== Wishlist =====

function addToWishlist(userId, productId) {
    const existing = db.prepare(`SELECT * FROM wishlist_items WHERE user_id = ? AND product_id = ?`).get(userId, productId);
    if (existing) return { already: true };
    return db.prepare(`INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)`).run(userId, productId);
}

function getWishlist(userId) {
    return db.prepare(`
        SELECT wi.*, p.name AS product_name, p.image_url, p.price
        FROM wishlist_items wi
        JOIN products p ON p.id = wi.product_id
        WHERE wi.user_id = ?
        ORDER BY wi.created_at DESC
    `).all(userId);
}

function removeFromWishlist(userId, productId) {
    return db.prepare(`DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?`).run(userId, productId);
}

// ===== Customer Addresses =====

function addAddress(userId, fullName, phone, country, city, address, postalCode) {
    return db.prepare(`
        INSERT INTO customer_addresses
        (user_id, full_name, phone, country, city, address, postal_code)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, fullName, phone || null, country || 'Morocco', city, address || null, postalCode || null);
}

function getAddresses(userId) {
    return db.prepare(`SELECT * FROM customer_addresses WHERE user_id = ? ORDER BY created_at DESC`).all(userId);
}

// ===== Shipping Methods =====

function getShippingMethods() {
    return db.prepare(`SELECT * FROM shipping_methods WHERE is_active = 1 ORDER BY cost ASC`).all();
}

// ===== Orders =====

function initiateMarketplaceOrder(userId, addressId, options = {}) {
    assertNoClientCompletion(options);
    const totalAmount = calculateCartTotal(userId);
    const payment = getEnterprisePaymentService().createPayment({
        userId,
        amount: totalAmount,
        currency: options.currency || 'MAD',
        provider: options.provider || 'stripe',
        paymentMethod: 'marketplace',
        metadata: { type: 'marketplace_order', address_id: addressId }
    });

    const result = db.prepare(`
        INSERT INTO orders (user_id, shipping_address_id, total_amount, status, payment_status, payment_id)
        VALUES (?, ?, ?, 'pending', 'pending', ?)
    `).run(userId, addressId || null, totalAmount, payment.transaction_id);

    const orderId = result.lastInsertRowid;
    copyCartItemsToOrder(orderId, userId);

    return {
        orderId,
        id: orderId,
        total_amount: totalAmount,
        status: 'pending',
        payment_status: 'pending',
        transaction_id: payment.transaction_id,
        requires_verification: true
    };
}

async function confirmMarketplaceOrderPayment(orderId, userId) {
    const order = getOrder(orderId);
    if (!order) throw new Error('Order not found');
    if (Number(order.user_id) !== Number(userId)) throw new Error('Forbidden');

    if (order.payment_status === 'paid') {
        return { ...order, success: true, already_confirmed: true };
    }
    if (order.status === 'cancelled' || order.payment_status === 'refunded') {
        throw new Error(`Order cannot be paid in status: ${order.status}/${order.payment_status}`);
    }
    if (order.payment_status !== 'pending') {
        throw new Error(`Order cannot be paid in payment_status: ${order.payment_status}`);
    }
    if (!order.payment_id) throw new Error('No payment reference on order');

    const verifyResult = await getEnterprisePaymentService().verifyPayment(userId, order.payment_id);
    if (!verifyResult.success || verifyResult.status !== 'completed') {
        return { order, payment: verifyResult, success: false };
    }

    const update = db.prepare(`
        UPDATE orders
        SET status = 'completed', payment_status = 'paid', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND payment_status = 'pending'
    `).run(orderId, userId);

    if (update.changes === 0) {
        const current = getOrder(orderId);
        if (current && current.payment_status === 'paid') {
            return { ...current, success: true, already_confirmed: true };
        }
        throw new Error('Order payment confirmation failed');
    }

    const settled = getOrder(orderId);
    recordMarketplaceSettlement(settled);
    return { ...settled, success: true };
}

function createOrder(userId, addressId, totalAmount) {
    throw new Error(
        'Direct createOrder(userId, addressId, totalAmount) is disabled (D2 Step 6). Use initiateMarketplaceOrder() and confirmMarketplaceOrderPayment().'
    );
}

function getOrders(userId) {
    if (userId) {
        return db.prepare(`
            SELECT * FROM orders
            WHERE user_id = ?
            ORDER BY created_at DESC
        `).all(userId);
    }
    return db.prepare(`
        SELECT * FROM orders
        ORDER BY created_at DESC
    `).all();
}

function getOrder(orderId) {
    const order = db.prepare(`
        SELECT * FROM orders WHERE id = ?
    `).get(orderId);

    if (order) {
        order.items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId);
        order.tracking = db.prepare(`SELECT * FROM order_tracking WHERE order_id = ? ORDER BY created_at DESC`).all(orderId);
    }
    return order;
}

// ===== Order Tracking =====

function updateOrderStatus(orderId, status, description, location, actorUserId = null) {
    const order = getOrder(orderId);
    if (!order) throw new Error('Order not found');
    if (actorUserId != null && Number(order.user_id) !== Number(actorUserId)) {
        throw new Error('Forbidden');
    }
    const normalized = String(status || '').toLowerCase();
    if (BLOCKED_ORDER_STATUSES.has(normalized)) {
        throw new Error('Order paid/completed status requires provider verification');
    }

    db.prepare(`
        UPDATE orders SET status = ? WHERE id = ?
    `).run(status, orderId);

    return db.prepare(`
        INSERT INTO order_tracking (order_id, status, description, location)
        VALUES (?, ?, ?, ?)
    `).run(orderId, status, description || null, location || null);
}

// ===== Returns =====

function createReturn(orderId, userId, productId, quantity, reason) {
    const returnNumber = 'RET-' + Date.now();
    return db.prepare(`
        INSERT INTO returns (return_number, order_id, user_id, product_id, quantity, reason, status)
        VALUES (?, ?, ?, ?, ?, ?, 'requested')
    `).run(returnNumber, orderId, userId, productId, quantity || 1, reason || null);
}

// ===== Refunds =====

function createRefund(orderId, userId, reason) {
    return db.prepare(`
        INSERT INTO refunds (order_id, user_id, reason, status)
        VALUES (?, ?, ?, 'pending')
    `).run(orderId, userId, reason || null);
}

// ===== Marketplace Analytics =====

function getAdminMarketplace() {
    const totalOrders = db.prepare(`SELECT COUNT(*) AS count FROM orders`).get();
    const totalRevenue = db.prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders`).get();
    const totalVendors = db.prepare(`SELECT COUNT(*) AS count FROM vendor_stores`).get();
    const totalProducts = db.prepare(`SELECT COUNT(*) AS count FROM products`).get();
    const totalPlatformFees = db.prepare(`SELECT COALESCE(SUM(platform_fee), 0) AS total FROM marketplace_revenue_shares`).get();
    const totalVendorEarnings = db.prepare(`SELECT COALESCE(SUM(vendor_earnings), 0) AS total FROM marketplace_revenue_shares`).get();
    const pendingOrders = db.prepare(`SELECT COUNT(*) AS count FROM orders WHERE status = 'pending'`).get();
    const completedOrders = db.prepare(`SELECT COUNT(*) AS count FROM orders WHERE status = 'completed'`).get();
    const totalReturns = db.prepare(`SELECT COUNT(*) AS count FROM returns`).get();
    const totalRefunds = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM refunds`).get();

    return {
        total_orders: totalOrders.count,
        total_revenue: totalRevenue.total,
        total_vendors: totalVendors.count,
        total_products: totalProducts.count,
        platform_fees: totalPlatformFees.total,
        vendor_earnings: totalVendorEarnings.total,
        pending_orders: pendingOrders.count,
        completed_orders: completedOrders.count,
        total_returns: totalReturns.count,
        total_refunds: totalRefunds.total
    };
}

function getVendorAnalytics(vendorId) {
    const orders = db.prepare(`SELECT COUNT(*) AS count FROM orders WHERE vendor_id = ?`).get(vendorId);
    const revenue = db.prepare(`SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE vendor_id = ?`).get(vendorId);
    const earnings = db.prepare(`SELECT COALESCE(SUM(vendor_earnings), 0) AS total FROM marketplace_revenue_shares WHERE vendor_id = ?`).get(vendorId);
    const products = db.prepare(`SELECT COUNT(*) AS count FROM products WHERE brand_id IN (SELECT id FROM brands WHERE id IN (SELECT DISTINCT brand_id FROM ads WHERE advertiser_id = ?))`).get(vendorId);

    return {
        total_orders: orders.count,
        total_revenue: revenue.total,
        vendor_earnings: earnings.total,
        total_products: products.count
    };
}

module.exports = {
    createVendorStore,
    getVendorStores,
    createProductVariant,
    getProductVariants,
    updateInventory,
    getInventory,
    addToCart,
    getCart,
    removeFromCart,
    addToWishlist,
    getWishlist,
    removeFromWishlist,
    addAddress,
    getAddresses,
    getShippingMethods,
    createOrder,
    initiateMarketplaceOrder,
    confirmMarketplaceOrderPayment,
    assertNoClientCompletion,
    resolveAuthenticatedUserId,
    getOrders,
    getOrder,
    updateOrderStatus,
    createReturn,
    createRefund,
    getAdminMarketplace,
    getVendorAnalytics
};