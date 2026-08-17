-- Migration: create_verification_system
-- Creates advertiser verification system tables with verification levels

-- Add verification columns to advertisers table
ALTER TABLE advertisers ADD COLUMN verified INTEGER DEFAULT 0;
ALTER TABLE advertisers ADD COLUMN verification_level VARCHAR(30) DEFAULT 'none';
ALTER TABLE advertisers ADD COLUMN verification_date DATETIME;
ALTER TABLE advertisers ADD COLUMN verified_brand INTEGER DEFAULT 0;

-- Create verification_requests table
CREATE TABLE IF NOT EXISTS verification_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    company_name VARCHAR(255),
    commercial_register VARCHAR(255),
    tax_number VARCHAR(255),
    national_id VARCHAR(255),
    passport_number VARCHAR(255),
    company_certificate VARCHAR(255),
    document_url TEXT,
    documents JSON,
    verification_level VARCHAR(30) DEFAULT 'basic',
    status VARCHAR(30) DEFAULT 'pending',
    admin_notes TEXT,
    rejection_reason TEXT,
    requested_documents TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME,
    reviewed_by INTEGER,
    FOREIGN KEY(advertiser_id) REFERENCES advertisers(id),
    FOREIGN KEY(reviewed_by) REFERENCES users(id)
);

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

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertisers_verified ON advertisers(verified);
CREATE INDEX IF NOT EXISTS idx_advertisers_verification_level ON advertisers(verification_level);
CREATE INDEX IF NOT EXISTS idx_verification_requests_advertiser ON verification_requests(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);
CREATE INDEX IF NOT EXISTS idx_verification_requests_level ON verification_requests(verification_level);
CREATE INDEX IF NOT EXISTS idx_verification_requests_created ON verification_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_verification_notifications_user ON verification_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_notifications_read ON verification_notifications(is_read);
