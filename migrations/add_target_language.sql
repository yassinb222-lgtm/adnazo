-- Migration: add_target_language
-- Adds target_language column to ads table for audience targeting

-- Add target_language column if it doesn't exist
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_language VARCHAR(50) DEFAULT 'Arabic';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_ads_target_language ON ads(target_language);

-- Migrate existing data: copy language to target_language if target_language is null
UPDATE ads 
SET target_language = COALESCE(language, 'Arabic')
WHERE target_language IS NULL OR target_language = 'Arabic';