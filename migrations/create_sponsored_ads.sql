-- Migration: create_sponsored_ads
-- Creates the sponsored_ads table

CREATE TABLE IF NOT EXISTS sponsored_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    pricing_model VARCHAR(10),
    cpc_price DECIMAL(10,2),
    cpm_price DECIMAL(10,2),
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_sponsored_ads_ad_id ON sponsored_ads(ad_id);
CREATE INDEX IF NOT EXISTS idx_sponsored_ads_campaign_id ON sponsored_ads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_sponsored_ads_pricing_model ON sponsored_ads(pricing_model);