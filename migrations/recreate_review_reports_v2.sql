-- Migration: recreate_review_reports_v2
-- Recreates the review_reports table with the new schema

DROP TABLE IF EXISTS review_reports;

CREATE TABLE review_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER,
    user_id INTEGER,
    reason VARCHAR(100),
    status VARCHAR(20) DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_review_reports_review_id ON review_reports(review_id);
CREATE INDEX IF NOT EXISTS idx_review_reports_user_id ON review_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_review_reports_status ON review_reports(status);