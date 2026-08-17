-- Migration: create_advertiser_badges
-- Creates the advertiser_badges table

CREATE TABLE IF NOT EXISTS advertiser_badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    badge_name VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_badges_advertiser_id ON advertiser_badges(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_badges_badge_name ON advertiser_badges(badge_name);