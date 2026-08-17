-- Update wallet_transactions table to use DECIMAL(14,2) for amount and balance_after

BEGIN TRANSACTION;

-- Create new table with DECIMAL precision
CREATE TABLE IF NOT EXISTS wallet_transactions_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    wallet_id INTEGER,
    transaction_type VARCHAR(50),
    amount DECIMAL(14,2),
    balance_after DECIMAL(14,2),
    status VARCHAR(20) DEFAULT 'completed',
    reference VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Copy existing data
INSERT OR IGNORE INTO wallet_transactions_new (id, user_id, wallet_id, transaction_type, amount, balance_after, status, reference, created_at)
SELECT id, user_id, wallet_id, transaction_type, amount, balance_after, status, reference, created_at FROM wallet_transactions;

-- Drop old table
DROP TABLE IF EXISTS wallet_transactions;

-- Rename new table
ALTER TABLE wallet_transactions_new RENAME TO wallet_transactions;

COMMIT;