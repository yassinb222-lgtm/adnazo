-- Migration: recreate_verification_logs_v2
-- Recreates the verification_logs table with the new schema

DROP TABLE IF EXISTS verification_logs;

CREATE TABLE verification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER,
    admin_id INTEGER,
    action VARCHAR(50),
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_logs_request_id ON verification_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_verification_logs_admin_id ON verification_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_verification_logs_action ON verification_logs(action);