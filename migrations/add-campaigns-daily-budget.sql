-- ============================================================
-- Migration: add-campaigns-daily-budget
-- Phase 8.12A — Campaign Domain Completion
--
-- Purpose: Add the `daily_budget` column to the `campaigns` table
--          if it does not already exist. This unblocks the
--          advertising-network-service `createCampaign` function.
--
-- Idempotent: Safe to run multiple times. No data loss.
-- No schema removals. Preserves all existing data.
-- ============================================================

-- Add daily_budget column if it does not exist (SQLite)
-- SQLite does not support "ADD COLUMN IF NOT EXISTS" directly,
-- so this is wrapped in application logic (see apply script).
-- The following is the target DDL:
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_budget DECIMAL(10,2) DEFAULT 0;