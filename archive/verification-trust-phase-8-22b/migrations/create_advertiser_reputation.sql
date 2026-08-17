-- Migration: create_advertiser_reputation
-- Creates advertiser reputation system to track performance metrics

-- Create advertiser_reputation table
CREATE TABLE IF NOT EXISTS advertiser_reputation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL UNIQUE,
    total_ads INTEGER DEFAULT 0,
    active_ads INTEGER DEFAULT 0,
    total_views INTEGER DEFAULT 0,
    total_clicks INTEGER DEFAULT 0,
    total_favorites INTEGER DEFAULT 0,
    reputation_score INTEGER DEFAULT 0,
    last_calculated DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (advertiser_id) REFERENCES advertisers(id) ON DELETE CASCADE
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_reputation_advertiser ON advertiser_reputation(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_reputation_score ON advertiser_reputation(reputation_score);