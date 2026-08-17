-- Migration: create_advertiser_trust_scores
-- Creates the advertiser_trust_scores table

CREATE TABLE IF NOT EXISTS advertiser_trust_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    trust_score REAL DEFAULT 0,
    average_rating REAL DEFAULT 0,
    reviews_count INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_trust_scores_advertiser_id ON advertiser_trust_scores(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_trust_scores_trust_score ON advertiser_trust_scores(trust_score);