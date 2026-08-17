-- Migration: update_ad_statuses
-- Updates the status column to support all advertisement statuses

-- SQLite doesn't support ENUM types, so we use VARCHAR with a check constraint
-- The status column already exists, we just need to ensure it supports all required values

-- Update any existing ads with old status values to new ones
UPDATE ads SET status = 'active' WHERE status = 'pending_review' AND is_draft = false;
UPDATE ads SET status = 'pending_review' WHERE status = 'pending_review' AND is_draft = true;
UPDATE ads SET status = 'archived' WHERE status = 'archived';

-- Note: The application code will handle the validation of status values
-- Valid statuses: active, paused, completed, archived, pending_review, rejected, expired