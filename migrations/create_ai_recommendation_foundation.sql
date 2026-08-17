-- Migration: create_ai_recommendation_foundation
-- Phase 14.3 — AI Recommendation Engine Foundation
-- Additive only — no breaking changes to existing schema

-- Unified event store for recommendation pipeline
CREATE TABLE IF NOT EXISTS ai_recommendation_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id TEXT,
    event_type TEXT NOT NULL,
    item_type TEXT,
    item_id INTEGER,
    category TEXT,
    country TEXT,
    language TEXT,
    context TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_rec_events_user_id ON ai_recommendation_events(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_rec_events_event_type ON ai_recommendation_events(event_type);
CREATE INDEX IF NOT EXISTS idx_ai_rec_events_item ON ai_recommendation_events(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_ai_rec_events_created_at ON ai_recommendation_events(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_rec_events_category ON ai_recommendation_events(category);
CREATE INDEX IF NOT EXISTS idx_ai_rec_events_country ON ai_recommendation_events(country);

-- Cached user profiles for recommendation engine
CREATE TABLE IF NOT EXISTS ai_user_profiles (
    user_id INTEGER PRIMARY KEY,
    profile_data TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_user_profiles_updated_at ON ai_user_profiles(updated_at);

-- Precomputed trending snapshots
CREATE TABLE IF NOT EXISTS ai_trending_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_type TEXT NOT NULL,
    dimension TEXT,
    dimension_value TEXT,
    ad_id INTEGER NOT NULL,
    score REAL NOT NULL DEFAULT 0,
    period_start DATETIME,
    period_end DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_trending_type ON ai_trending_snapshots(snapshot_type);
CREATE INDEX IF NOT EXISTS idx_ai_trending_dimension ON ai_trending_snapshots(dimension, dimension_value);
CREATE INDEX IF NOT EXISTS idx_ai_trending_ad_id ON ai_trending_snapshots(ad_id);
CREATE INDEX IF NOT EXISTS idx_ai_trending_score ON ai_trending_snapshots(score DESC);
