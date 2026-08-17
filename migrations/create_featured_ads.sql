-- Migration: create_featured_ads
-- Creates the featured_ads table

CREATE TABLE IF NOT EXISTS featured_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    priority_level INTEGER DEFAULT 1,
    expires_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_featured_ads_ad_id ON featured_ads(ad_id);
CREATE INDEX IF NOT EXISTS idx_featured_ads_priority_level ON featured_ads(priority_level);
CREATE INDEX IF NOT EXISTS idx_featured_ads_expires_at ON featured_ads(expires_at);