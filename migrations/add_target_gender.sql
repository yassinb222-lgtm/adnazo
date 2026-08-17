-- Migration: add_target_gender
-- Adds target_gender column to ads table for audience targeting

-- Add target_gender column if it doesn't exist
ALTER TABLE ads ADD COLUMN IF NOT EXISTS target_gender VARCHAR(20) DEFAULT 'All';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_ads_target_gender ON ads(target_gender);

-- Migrate existing data: copy gender_target to target_gender if target_gender is null
UPDATE ads 
SET target_gender = COALESCE(gender_target, 'All')
WHERE target_gender IS NULL OR target_gender = 'All';