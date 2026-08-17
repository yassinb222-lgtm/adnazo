-- Migration: add_target_interests
-- Adds target_interests column to ads table for audience targeting

-- Add target_interests column if it doesn't exist
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_interests TEXT;

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_ads_target_interests ON ads(target_interests);