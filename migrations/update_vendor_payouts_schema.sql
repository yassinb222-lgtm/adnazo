-- Update vendor_payouts table to use requested schema
-- Columns: id, vendor_id, amount DECIMAL(14,2), status, method, created_at

BEGIN TRANSACTION;

-- Create new table with requested schema
CREATE TABLE IF NOT EXISTS vendor_payouts_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id INTEGER,
    amount DECIMAL(14,2),
    status VARCHAR(50) DEFAULT 'pending',
    method VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Copy existing data (map payout_method -> method)
INSERT OR IGNORE INTO vendor_payouts_new (id, vendor_id, amount, status, method, created_at)
SELECT id,
       vendor_id,
       amount,
       COALESCE(status, 'pending'),
       COALESCE(payout_method, 'bank_transfer'),
       created_at
FROM vendor_payouts;

-- Drop old table
DROP TABLE IF EXISTS vendor_payouts;

-- Rename new table
ALTER TABLE vendor_payouts_new RENAME TO vendor_payouts;

COMMIT;