-- Migration: recreate_invoices
-- Recreates invoices table with the exact schema specified

-- Drop existing table
DROP TABLE IF EXISTS invoices;

-- Create invoices table with exact schema
CREATE TABLE invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    payment_id INTEGER,
    invoice_number VARCHAR(100),
    amount DECIMAL(10,2),
    status VARCHAR(30),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON invoices(user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_payment_id ON invoices(payment_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);