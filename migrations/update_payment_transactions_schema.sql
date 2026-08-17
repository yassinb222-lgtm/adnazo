-- Update payment_transactions table to use requested schema
-- Columns: id, user_id, provider, transaction_id, amount DECIMAL(14,2), currency, status, created_at

BEGIN TRANSACTION;

-- Create new table with requested schema
CREATE TABLE IF NOT EXISTS payment_transactions_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    provider VARCHAR(50),
    transaction_id VARCHAR(255),
    amount DECIMAL(14,2),
    currency VARCHAR(10),
    status VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Copy existing data (map reference -> transaction_id)
INSERT OR IGNORE INTO payment_transactions_new (id, user_id, provider, transaction_id, amount, currency, status, created_at)
SELECT id,
       user_id,
       COALESCE(provider, 'stripe'),
       COALESCE(reference, 'TXN-' || id),
       amount,
       COALESCE(currency, 'USD'),
       COALESCE(status, 'pending'),
       created_at
FROM payment_transactions;

-- Drop old table
DROP TABLE IF EXISTS payment_transactions;

-- Rename new table
ALTER TABLE payment_transactions_new RENAME TO payment_transactions;

COMMIT;