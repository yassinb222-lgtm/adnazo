-- Migration: add_target_age_group
-- Adds target_age_group column to ads table for audience targeting

-- Add target_age_group column if it doesn't exist
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_age_group VARCHAR(50) DEFAULT '18-24';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_ads_target_age_group ON ads(target_age_group);

-- Migrate existing data: copy age_target to target_age_group if target_age_group is null
UPDATE ads 
SET target_age_group = COALESCE(age_target, '18-24')
WHERE target_age_group IS NULL OR target_age_group = '18-24';