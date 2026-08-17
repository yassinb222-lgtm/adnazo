-- Migration: create_advertiser_analytics
-- Creates advertiser analytics table to track performance metrics

-- Create advertiser_analytics table
CREATE TABLE IF NOT EXISTS advertiser_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER UNIQUE,
    total_views INTEGER DEFAULT 0,
    total_clicks INTEGER DEFAULT 0,
    total_favorites INTEGER DEFAULT 0,
    total_ads INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (advertiser_id) REFERENCES advertisers(id) ON DELETE CASCADE
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_analytics_advertiser ON advertiser_analytics(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_analytics_created ON advertiser_analytics(created_at);