-- Migration: create_ad_campaigns
-- Creates the ad_campaigns table

CREATE TABLE IF NOT EXISTS ad_campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    campaign_name VARCHAR(255),
    campaign_type VARCHAR(30),
    budget DECIMAL(12,2),
    spent DECIMAL(12,2) DEFAULT 0,
    status VARCHAR(30) DEFAULT 'active',
    start_date DATETIME,
    end_date DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_advertiser_id ON ad_campaigns(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status ON ad_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_type ON ad_campaigns(campaign_type);