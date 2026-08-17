-- Enterprise Payment System
-- Creates tables for Stripe, PayPal, Apple Pay, Google Pay, bank cards, wallets, vendor payouts, revenue sharing, subscriptions, recurring billing, invoices, refunds, financial analytics, transactions, and fraud protection

-- ===== Payment Providers =====
CREATE TABLE IF NOT EXISTS payment_providers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider_name VARCHAR(50),
    provider_key VARCHAR(50),
    is_active INTEGER DEFAULT 1,
    config TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Payment Methods =====
CREATE TABLE IF NOT EXISTS payment_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    method_type VARCHAR(50),
    provider VARCHAR(50),
    last_four VARCHAR(10),
    card_brand VARCHAR(20),
    is_default INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Payment Transactions =====
CREATE TABLE IF NOT EXISTS payment_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    transaction_type VARCHAR(50),
    provider VARCHAR(50),
    amount REAL DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    status VARCHAR(20) DEFAULT 'pending',
    reference VARCHAR(100),
    metadata TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Wallets =====
CREATE TABLE IF NOT EXISTS wallets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    balance REAL DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Wallet Transactions =====
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    wallet_id INTEGER,
    transaction_type VARCHAR(50),
    amount REAL DEFAULT 0,
    balance_after REAL DEFAULT 0,
    status VARCHAR(20) DEFAULT 'completed',
    reference VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Vendor Payouts =====
CREATE TABLE IF NOT EXISTS vendor_payouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id INTEGER,
    amount REAL DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    status VARCHAR(20) DEFAULT 'pending',
    payout_method VARCHAR(50),
    reference VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Revenue Shares =====
CREATE TABLE IF NOT EXISTS revenue_shares (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    transaction_id INTEGER,
    platform_share REAL DEFAULT 0,
    advertiser_share REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Recurring Billing =====
CREATE TABLE IF NOT EXISTS recurring_billing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    plan_id INTEGER,
    amount REAL DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    billing_cycle VARCHAR(20),
    next_billing_date DATETIME,
    status VARCHAR(20) DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Financial Analytics =====
CREATE TABLE IF NOT EXISTS financial_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_type VARCHAR(100),
    metric_value TEXT,
    period VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Fraud Flags =====
CREATE TABLE IF NOT EXISTS payment_fraud_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id INTEGER,
    user_id INTEGER,
    fraud_score REAL DEFAULT 0,
    fraud_type VARCHAR(100),
    details TEXT,
    status VARCHAR(20) DEFAULT 'flagged',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);