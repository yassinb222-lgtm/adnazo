-- Migration: create_recommendations_table
-- Stores pre-computed recommendations for users and items

CREATE TABLE IF NOT EXISTS recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INT REFERENCES users(id),
    source_type VARCHAR(20), -- 'product', 'ad', 'brand'
    source_id INT,
    target_type VARCHAR(20), -- 'product', 'ad', 'brand'
    target_id INT,
    recommendation_type VARCHAR(30), -- 'similar', 'related', 'trending', 'recently_viewed'
    score REAL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_recommendations_user_id ON recommendations(user_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_source ON recommendations(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_target ON recommendations(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_recommendations_type ON recommendations(recommendation_type);
CREATE INDEX IF NOT EXISTS idx_recommendations_score ON recommendations(score DESC);
