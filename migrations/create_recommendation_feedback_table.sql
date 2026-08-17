-- Migration: create_recommendation_feedback_table
-- Tracks user feedback (click/dismiss) on recommendations

CREATE TABLE IF NOT EXISTS recommendation_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INT NOT NULL REFERENCES users(id),
    recommendation_id INT REFERENCES recommendations(id),
    target_type VARCHAR(20), -- 'product', 'ad', 'brand'
    target_id INT,
    action VARCHAR(20), -- 'click', 'dismiss', 'save'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_user_id ON recommendation_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_target ON recommendation_feedback(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_feedback_action ON recommendation_feedback(action);
