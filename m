-- Migration: create_advertiser_verifications
-- Creates the advertiser_verifications table

CREATE TABLE IF NOT EXISTS advertiser_verifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    verification_level VARCHAR(50),
    status VARCHAR(50) DEFAULT 'pending',
    commercial_registration TEXT,
    tax_document TEXT,
    identity_document TEXT,
    passport_document TEXT,
    notes TEXT,
    verified_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_verifications_user_id ON advertiser_verifications(user_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_verifications_status ON advertiser_verifications(status);
CREATE INDEX IF NOT EXISTS idx_advertiser_verifications_level ON advertiser_verifications(verification_level);
CREATE INDEX IF NOT EXISTS idx_advertiser_verifications_created ON advertiser_verifications(created_at);