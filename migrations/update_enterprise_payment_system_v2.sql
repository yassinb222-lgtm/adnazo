-- Enterprise Payment System v2
-- Adds enhanced tables: invoices, payout_methods, exchange_rates, payment_fraud_rules

-- ===== Invoices Table =====
CREATE TABLE IF NOT EXISTS enterprise_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    invoice_number VARCHAR(50) UNIQUE,
    amount REAL DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    status VARCHAR(20) DEFAULT 'unpaid',
    description TEXT,
    due_date DATETIME,
    paid_at DATETIME,
    transaction_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Payout Methods =====
CREATE TABLE IF NOT EXISTS vendor_payout_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id INTEGER,
    method_type VARCHAR(50),
    account_details TEXT,
    is_default INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Exchange Rates =====
CREATE TABLE IF NOT EXISTS currency_exchange_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    base_currency VARCHAR(10) DEFAULT 'USD',
    target_currency VARCHAR(10),
    rate REAL DEFAULT 1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Payment Fraud Rules =====
CREATE TABLE IF NOT EXISTS payment_fraud_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_name VARCHAR(100),
    rule_type VARCHAR(50),
    threshold REAL DEFAULT 0,
    action VARCHAR(50),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed Payment Providers =====
INSERT OR IGNORE INTO payment_providers (provider_name, provider_key, is_active, config) VALUES
('Stripe', 'stripe', 1, '{"webhook_url":"/webhooks/stripe","currencies":["USD","EUR","GBP"]}'),
('PayPal', 'paypal', 1, '{"webhook_url":"/webhooks/paypal","currencies":["USD","EUR","GBP"]}'),
('Apple Pay', 'apple_pay', 1, '{"currencies":["USD","EUR","GBP"]}'),
('Google Pay', 'google_pay', 1, '{"currencies":["USD","EUR","GBP"]}'),
('Bank Card', 'bank_card', 1, '{"currencies":["USD","EUR","GBP","MAD","SAR","AED"]}');

-- ===== Seed Exchange Rates (approximate) =====
INSERT OR IGNORE INTO currency_exchange_rates (base_currency, target_currency, rate) VALUES
('USD', 'USD', 1.0),
('USD', 'EUR', 0.92),
('USD', 'GBP', 0.79),
('USD', 'MAD', 9.98),
('USD', 'SAR', 3.75),
('USD', 'AED', 3.67);

-- ===== Seed Fraud Rules =====
INSERT OR IGNORE INTO payment_fraud_rules (rule_name, rule_type, threshold, action, is_active) VALUES
('High Amount', 'amount', 10000, 'flag', 1),
('High Frequency', 'frequency', 100, 'flag', 1),
('New User Large Payment', 'amount', 5000, 'review', 1),
('Multiple Wallets', 'wallet_count', 3, 'flag', 1);