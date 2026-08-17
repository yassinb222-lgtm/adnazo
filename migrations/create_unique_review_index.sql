-- Migration: create_unique_review_index
-- Creates a unique index to prevent duplicate reviews

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_review
ON reviews(user_id, target_type, target_id);