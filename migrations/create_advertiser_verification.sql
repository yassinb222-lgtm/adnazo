-- Migration: create_advertiser_verification
-- Creates the advertiser_verification table

CREATE TABLE IF NOT EXISTS advertiser_verification (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    email_verified BOOLEAN DEFAULT 0,
    phone_verified BOOLEAN DEFAULT 0,
    identity_verified BOOLEAN DEFAULT 0,
    company_verified BOOLEAN DEFAULT 0,
    website_verified BOOLEAN DEFAULT 0,
    verified_badge BOOLEAN DEFAULT 0,
    verified_at DATETIME
);

CREATE INDEX IF NOT EXISTS idx_advertiser_verification_advertiser_id ON advertiser_verification(advertiser_id);