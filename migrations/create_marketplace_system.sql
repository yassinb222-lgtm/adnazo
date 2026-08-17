-- Enterprise Marketplace & E-Commerce System
-- Creates tables for multi-vendor marketplace, products, orders, cart, wishlist, reviews, returns, refunds

-- ===== Vendor Stores =====
CREATE TABLE IF NOT EXISTS vendor_stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER,
    store_name VARCHAR(255),
    logo_url TEXT,
    banner_url TEXT,
    description TEXT,
    country VARCHAR(100),
    city VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Product Variants =====
CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    variant_name VARCHAR(100),
    variant_value VARCHAR(100),
    stock INTEGER DEFAULT 0,
    price DECIMAL(12,2),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Product Inventory =====
CREATE TABLE IF NOT EXISTS product_inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    variant_id INTEGER,
    quantity INTEGER DEFAULT 0,
    low_stock_threshold INTEGER DEFAULT 5,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Carts =====
CREATE TABLE IF NOT EXISTS carts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Shopping Cart =====
CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cart_id INTEGER,
    product_id INTEGER,
    variant_id INTEGER,
    quantity INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Product Reviews =====
CREATE TABLE IF NOT EXISTS product_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    user_id INTEGER,
    rating INTEGER,
    review TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Wishlists =====
CREATE TABLE IF NOT EXISTS wishlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    product_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Wishlist =====
CREATE TABLE IF NOT EXISTS wishlist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    product_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Customer Addresses =====
CREATE TABLE IF NOT EXISTS customer_addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    full_name VARCHAR(255),
    phone VARCHAR(50),
    country VARCHAR(100),
    city VARCHAR(100),
    address TEXT,
    postal_code VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Shipping Methods =====
CREATE TABLE IF NOT EXISTS shipping_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    description TEXT,
    cost DECIMAL(12,2),
    estimated_days VARCHAR(50),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Orders =====
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    total_amount DECIMAL(12,2),
    status VARCHAR(50) DEFAULT 'pending',
    payment_status VARCHAR(50) DEFAULT 'pending',
    shipping_address_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Order Items =====
CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    product_id INTEGER,
    variant_id INTEGER,
    quantity INTEGER,
    price DECIMAL(12,2)
);

-- ===== Order Tracking =====
CREATE TABLE IF NOT EXISTS order_tracking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    status VARCHAR(30),
    description TEXT,
    location VARCHAR(255),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Returns =====
CREATE TABLE IF NOT EXISTS returns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_number VARCHAR(50) UNIQUE,
    order_id INTEGER,
    user_id INTEGER,
    product_id INTEGER,
    quantity INTEGER DEFAULT 1,
    reason VARCHAR(255),
    status VARCHAR(30) DEFAULT 'requested',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Refunds =====
CREATE TABLE IF NOT EXISTS refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    user_id INTEGER,
    reason TEXT,
    status VARCHAR(50) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Revenue Sharing =====
CREATE TABLE IF NOT EXISTS revenue_shares (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    vendor_id INTEGER,
    product_id INTEGER,
    product_price DECIMAL(12,2),
    platform_fee DECIMAL(12,2),
    vendor_earnings DECIMAL(12,2),
    fee_percentage DECIMAL(5,2) DEFAULT 10,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed Shipping Methods =====
INSERT OR IGNORE INTO shipping_methods (name, description, cost, estimated_days, is_active) VALUES
('Standard Shipping', 'Standard delivery within Morocco', 25, '3-5 days', 1),
('Express Shipping', 'Express delivery within Morocco', 50, '1-2 days', 1),
('International Shipping', 'International delivery', 150, '7-14 days', 1);