-- Update wallets table to use DECIMAL(14,2) for balance precision

BEGIN TRANSACTION;

-- Create new table with DECIMAL precision
CREATE TABLE IF NOT EXISTS wallets_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    balance DECIMAL(14,2) DEFAULT 0,
    currency VARCHAR(10) DEFAULT 'USD',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Copy existing data
INSERT OR IGNORE INTO wallets_new (id, user_id, balance, currency, is_active, created_at)
SELECT id, user_id, balance, currency, is_active, created_at FROM wallets;

-- Drop old table
DROP TABLE IF EXISTS wallets;

-- Rename new table
ALTER TABLE wallets_new RENAME TO wallets;

COMMIT;