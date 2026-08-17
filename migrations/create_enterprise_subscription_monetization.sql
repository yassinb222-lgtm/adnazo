-- Enterprise Subscription & Monetization System
-- Creates tables for plans, subscriptions, featured ads, pinned ads, coupons, and billing

-- ===== Subscription Plans =====
CREATE TABLE IF NOT EXISTS subscription_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    price DECIMAL(10,2),
    billing_cycle VARCHAR(20),
    max_ads INTEGER,
    max_products INTEGER,
    featured_ads INTEGER,
    priority_rank INTEGER,
    verification_included INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== User Subscriptions =====
CREATE TABLE IF NOT EXISTS user_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    plan_id INTEGER,
    status VARCHAR(30) DEFAULT 'active',
    start_date DATETIME,
    end_date DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Featured Ads =====
CREATE TABLE IF NOT EXISTS featured_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_date DATETIME,
    is_active BOOLEAN DEFAULT true,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Pinned Ads =====
CREATE TABLE IF NOT EXISTS pinned_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    category VARCHAR(100),
    start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_date DATETIME,
    is_active BOOLEAN DEFAULT true,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Coupons =====
CREATE TABLE IF NOT EXISTS coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code VARCHAR(50) UNIQUE,
    discount_type VARCHAR(20),
    discount_value DECIMAL(10,2),
    expires_at DATETIME,
    active INTEGER DEFAULT 1
);

-- ===== Payments =====
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subscription_id INTEGER,
    amount DECIMAL(10,2),
    payment_method VARCHAR(50),
    payment_status VARCHAR(30),
    transaction_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Invoices =====
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    payment_id INTEGER,
    invoice_number VARCHAR(100),
    amount DECIMAL(10,2),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed Plans =====
INSERT OR IGNORE INTO subscription_plans
(
    name,
    price,
    billing_cycle,
    max_ads,
    max_products,
    featured_ads,
    priority_rank,
    verification_included
)
VALUES
('Free', 0, 'monthly', 5, 10, 0, 0, 0),
('Pro', 19.99, 'monthly', 100, 500, 10, 1, 0),
('Business', 99.99, 'monthly', 999999, 999999, 100, 2, 1);
