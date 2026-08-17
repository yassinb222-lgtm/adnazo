-- Migration: add_ad_type_to_ads
-- Adds ad_type column to support different advertisement types

-- SQLite doesn't support IF NOT EXISTS in ALTER TABLE, so we need to handle it differently
-- The column will be added by the application code if it doesn't exist

-- Add index for better query performance (SQLite syntax)
CREATE INDEX IF NOT EXISTS idx_ads_ad_type ON ads(ad_type);

-- Update existing ads to have a default type
UPDATE ads SET ad_type = 'image' WHERE ad_type IS NULL;
