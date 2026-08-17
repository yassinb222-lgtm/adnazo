-- Migration: update_verification_system_v2
-- Enhances verification system with levels, notifications, and additional features

-- Add new columns to verification_requests table if they don't exist
ALTER TABLE verification_requests ADD COLUMN national_id VARCHAR(255);
ALTER TABLE verification_requests ADD COLUMN passport_number VARCHAR(255);
ALTER TABLE verification_requests ADD COLUMN company_certificate VARCHAR(255);
ALTER TABLE verification_requests ADD COLUMN documents JSON;
ALTER TABLE verification_requests ADD COLUMN verification_level VARCHAR(30) DEFAULT 'basic';
ALTER TABLE verification_requests ADD COLUMN admin_notes TEXT;
ALTER TABLE verification_requests ADD COLUMN rejection_reason TEXT;
ALTER TABLE verification_requests ADD COLUMN requested_documents TEXT;
ALTER TABLE verification_requests ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE verification_requests ADD COLUMN reviewed_at DATETIME;
ALTER TABLE verification_requests ADD COLUMN reviewed_by INTEGER;

-- Create verification_notifications table
CREATE TABLE IF NOT EXISTS verification_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    request_id INTEGER NOT NULL,
    type VARCHAR(30) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(request_id) REFERENCES verification_requests(id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_verification_requests_level ON verification_requests(verification_level);
CREATE INDEX IF NOT EXISTS idx_verification_notifications_user ON verification_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_notifications_read ON verification_notifications(is_read);