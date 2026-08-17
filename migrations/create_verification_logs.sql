-- Migration: create_verification_logs
-- Creates the verification_logs table for tracking admin verification actions

CREATE TABLE IF NOT EXISTS verification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    verification_id INTEGER,
    action VARCHAR(50),
    admin_id INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_verification_logs_verification_id ON verification_logs(verification_id);
CREATE INDEX IF NOT EXISTS idx_verification_logs_admin_id ON verification_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_verification_logs_action ON verification_logs(action);
CREATE INDEX IF NOT EXISTS idx_verification_logs_created_at ON verification_logs(created_at);