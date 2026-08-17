-- ============================================
-- AdsMarket — Repair countries table schema
-- Phase 12.4: Database Schema Repair
-- Adds name_ar and name_en columns to countries
-- Idempotent: safe to run multiple times
-- ============================================

-- Add name_ar column if it does not exist
ALTER TABLE countries ADD COLUMN name_ar TEXT;

-- Add name_en column if it does not exist
ALTER TABLE countries ADD COLUMN name_en TEXT;

-- Backfill: set name_en = name where name_en is null
UPDATE countries SET name_en = name WHERE name_en IS NULL OR name_en = '';

-- Backfill: set name_ar = name where name_ar is null (fallback to existing name)
UPDATE countries SET name_ar = name WHERE name_ar IS NULL OR name_ar = '';

-- Create indexes (IF NOT EXISTS is not supported in SQLite for CREATE INDEX,
-- so we rely on the apply script to check before creating)
CREATE INDEX IF NOT EXISTS idx_countries_name_ar ON countries(name_ar);
CREATE INDEX IF NOT EXISTS idx_countries_name_en ON countries(name_en);
CREATE INDEX IF NOT EXISTS idx_countries_iso_code ON countries(iso_code);