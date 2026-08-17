-- Migration: add_age_targeting_to_ads
-- Adds age targeting fields to the ads table

-- Add age_target field to store the target age group
ALTER TABLE ads ADD COLUMN age_target VARCHAR(20) DEFAULT 'all';

-- Add age_min field for custom age range minimum
ALTER TABLE ads ADD COLUMN age_min INT DEFAULT NULL;

-- Add age_max field for custom age range maximum
ALTER TABLE ads ADD COLUMN age_max INT DEFAULT NULL;

-- Create index for age targeting queries
CREATE INDEX IF NOT EXISTS idx_ads_age_target ON ads(age_target);
CREATE INDEX IF NOT EXISTS idx_ads_age_range ON ads(age_min, age_max);

-- Valid age_target values:
-- '18-24', '25-34', '35-44', '45-54', '55-64', '65+', 'all'
-- When age_target is 'custom', age_min and age_max define the range
