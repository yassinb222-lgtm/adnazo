-- Migration: create_ratings_summary
-- Creates the ratings_summary table

CREATE TABLE IF NOT EXISTS ratings_summary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_type VARCHAR(30),
    target_id INTEGER,
    average_rating REAL DEFAULT 0,
    total_reviews INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ratings_summary_target ON ratings_summary(target_type, target_id);