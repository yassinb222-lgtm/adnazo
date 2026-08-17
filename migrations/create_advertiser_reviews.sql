-- Migration: create_advertiser_reviews
-- Creates the advertiser_reviews table

CREATE TABLE IF NOT EXISTS advertiser_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    user_id INTEGER,
    rating INTEGER,
    review TEXT,
    status VARCHAR(30) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_advertiser_reviews_advertiser_id ON advertiser_reviews(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_reviews_user_id ON advertiser_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_advertiser_reviews_status ON advertiser_reviews(status);
CREATE INDEX IF NOT EXISTS idx_advertiser_reviews_rating ON advertiser_reviews(rating);