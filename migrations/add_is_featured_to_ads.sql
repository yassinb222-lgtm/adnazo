-- Migration: add_is_featured_to_ads
-- Adds is_featured column to ads table for featured ads logic

ALTER TABLE ads ADD COLUMN is_featured INTEGER DEFAULT 0;