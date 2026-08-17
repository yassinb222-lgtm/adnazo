-- Migration: create_trust_reputation_system
-- Creates tables for the Trust & Reputation System

-- Reviews table with ratings and moderation
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review_text TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    is_hidden BOOLEAN DEFAULT false,
    is_flagged BOOLEAN DEFAULT false,
    flag_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(advertiser_id, user_id)
);

-- Trust scores table
CREATE TABLE IF NOT EXISTS trust_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL UNIQUE,
    trust_score REAL DEFAULT 0,
    average_rating REAL DEFAULT 0,
    review_count INTEGER DEFAULT 0,
    verification_bonus REAL DEFAULT 0,
    account_age_bonus REAL DEFAULT 0,
    ads_quality_score REAL DEFAULT 0,
    fraud_penalty REAL DEFAULT 0,
    calculated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Reputation badges table
CREATE TABLE IF NOT EXISTS reputation_badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    badge_type VARCHAR(50) NOT NULL,
    badge_name VARCHAR(100) NOT NULL,
    awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(advertiser_id, badge_type)
);

-- Fraud detection flags
CREATE TABLE IF NOT EXISTS fraud_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER,
    advertiser_id INTEGER,
    user_id INTEGER,
    flag_type VARCHAR(50) NOT NULL,
    reason TEXT,
    is_resolved BOOLEAN DEFAULT false,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_reviews_advertiser_id ON reviews(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_reviews_user_id ON reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status);
CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating);
CREATE INDEX IF NOT EXISTS idx_trust_scores_advertiser_id ON trust_scores(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_reputation_badges_advertiser_id ON reputation_badges(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_fraud_flags_review_id ON fraud_flags(review_id);
CREATE INDEX IF NOT EXISTS idx_fraud_flags_advertiser_id ON fraud_flags(advertiser_id);