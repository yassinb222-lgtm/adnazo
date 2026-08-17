-- Migration: recreate_payments
-- Recreates payments table with the exact schema specified

-- Drop existing table
DROP TABLE IF EXISTS payments;

-- Create payments table with exact schema
CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subscription_id INTEGER,
    amount DECIMAL(10,2),
    currency VARCHAR(10),
    provider VARCHAR(50),
    transaction_id VARCHAR(255),
    status VARCHAR(30),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_subscription_id ON payments(subscription_id);
CREATE INDEX IF NOT EXISTS idx_payments_provider ON payments(provider);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at);