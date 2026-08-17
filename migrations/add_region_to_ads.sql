-- Migration: add_region_to_ads
-- Adds `region` column to `ads` table

ALTER TABLE ads
ADD COLUMN region VARCHAR(100);
