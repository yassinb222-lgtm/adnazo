-- Migration: add_ad_objective_to_ads
-- Adds ad_objective column to support different advertisement objectives

-- Add index for better query performance (SQLite syntax)
CREATE INDEX IF NOT EXISTS idx_ads_ad_objective ON ads(ad_objective);

-- Update existing ads to have a default objective
UPDATE ads SET ad_objective = 'reach' WHERE ad_objective IS NULL;