/**
 * Commerce Platform Schema (Phase 15.2)
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

function addColumnIfMissing(table, column, definition) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some(c => c.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

function ensureIndex(sql) {
    try { db.exec(sql); } catch (_) {}
}

function ensureSchema() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_commerce_platform.sql'),
        'utf8'
    );
    db.exec(sql);

    const extensions = [
        ['carts', 'guest_session_id', 'TEXT'],
        ['carts', 'status', "TEXT DEFAULT 'active'"],
        ['carts', 'deleted_at', 'DATETIME'],
        ['carts', 'updated_at', 'DATETIME'],
        ['cart_items', 'store_id', 'INTEGER'],
        ['cart_items', 'ad_id', 'INTEGER'],
        ['cart_items', 'inventory_id', 'INTEGER'],
        ['cart_items', 'name', 'TEXT'],
        ['cart_items', 'unit_price', 'REAL DEFAULT 0'],
        ['cart_items', 'deleted_at', 'DATETIME'],
        ['cart_items', 'updated_at', 'DATETIME'],
        ['orders', 'order_number', 'TEXT'],
        ['orders', 'store_id', 'INTEGER'],
        ['orders', 'subtotal', 'REAL DEFAULT 0'],
        ['orders', 'tax_amount', 'REAL DEFAULT 0'],
        ['orders', 'shipping_amount', 'REAL DEFAULT 0'],
        ['orders', 'discount_amount', 'REAL DEFAULT 0'],
        ['orders', 'coupon_code', 'TEXT'],
        ['orders', 'shipping_address', 'TEXT'],
        ['orders', 'payment_id', 'TEXT'],
        ['orders', 'deleted_at', 'DATETIME'],
        ['orders', 'updated_at', 'DATETIME'],
        ['order_items', 'store_id', 'INTEGER'],
        ['order_items', 'ad_id', 'INTEGER'],
        ['order_items', 'inventory_id', 'INTEGER'],
        ['order_items', 'name', 'TEXT'],
        ['order_items', 'unit_price', 'REAL DEFAULT 0'],
        ['order_items', 'vendor_id', 'INTEGER'],
        ['order_items', 'fulfillment_status', "TEXT DEFAULT 'pending'"],
        ['order_items', 'line_total', 'REAL DEFAULT 0'],
        ['order_items', 'deleted_at', 'DATETIME'],
        ['coupons', 'min_order_amount', 'REAL DEFAULT 0'],
        ['coupons', 'max_uses', 'INTEGER DEFAULT -1'],
        ['coupons', 'use_count', 'INTEGER DEFAULT 0'],
        ['coupons', 'store_id', 'INTEGER'],
        ['coupons', 'discount_type', "TEXT DEFAULT 'percent'"],
        ['coupons', 'discount_value', 'REAL DEFAULT 0'],
        ['coupons', 'is_active', 'INTEGER DEFAULT 1'],
        ['coupons', 'deleted_at', 'DATETIME'],
        ['invoices', 'order_id', 'INTEGER'],
        ['invoices', 'subtotal', 'REAL DEFAULT 0'],
        ['invoices', 'tax_amount', 'REAL DEFAULT 0'],
        ['invoices', 'shipping_amount', 'REAL DEFAULT 0'],
        ['invoices', 'discount_amount', 'REAL DEFAULT 0'],
        ['invoices', 'total_amount', 'REAL DEFAULT 0'],
        ['invoices', 'pdf_path', 'TEXT'],
        ['invoices', 'summary_json', 'TEXT'],
        ['invoices', 'deleted_at', 'DATETIME']
    ];
    for (const [table, col, def] of extensions) {
        try { addColumnIfMissing(table, col, def); } catch (_) {}
    }

    const indexes = [
        'CREATE INDEX IF NOT EXISTS idx_carts_user_id ON carts(user_id)',
        'CREATE INDEX IF NOT EXISTS idx_carts_guest_session ON carts(guest_session_id)',
        'CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON cart_items(cart_id)',
        'CREATE INDEX IF NOT EXISTS idx_cart_items_store_id ON cart_items(store_id)',
        'CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id)',
        'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)',
        'CREATE INDEX IF NOT EXISTS idx_orders_order_number ON orders(order_number)',
        'CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id)',
        'CREATE INDEX IF NOT EXISTS idx_shipments_order_id ON shipments(order_id)',
        'CREATE INDEX IF NOT EXISTS idx_shipments_tracking ON shipments(tracking_number)',
        'CREATE INDEX IF NOT EXISTS idx_invoices_order_id ON invoices(order_id)',
        'CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code)',
        'CREATE INDEX IF NOT EXISTS idx_shipping_events_shipment_id ON shipping_events(shipment_id)'
    ];
    for (const idx of indexes) ensureIndex(idx);
}

module.exports = { ensureSchema, addColumnIfMissing };
