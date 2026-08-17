-- ============================================================
-- Migration: expand-campaigns-schema
-- Phase 8.13 — Campaign Schema Alignment Implementation
--
-- Purpose: Add the 7 campaign-service columns to the `campaigns`
--          table if they do not already exist. Aligns the schema
--          per PHASE_8_12D_CAMPAIGN_ALIGNMENT_PLAN.md (Option A:
--          advertising-network canonical base + campaign-service
--          extension).
--
-- Idempotent: Safe to run multiple times. No data loss.
-- No table recreation. Preserves all existing data.
-- ============================================================

-- Add campaign-service columns if they do not exist (application-wrapped, see apply script)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS ad_id INTEGER;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS cpc DECIMAL(10,2) DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS cpm DECIMAL(10,2) DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS impressions INTEGER DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS clicks INTEGER DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS start_date DATETIME DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS end_date DATETIME;