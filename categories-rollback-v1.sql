-- categories-rollback-v1.sql
-- Phase 8.6.2: Categories Schema Remediation (rollback)
-- REVERTS the canonical schema back to the legacy `name`-based schema.
-- SCOPE: CATEGORIES ONLY.
--
-- NOTE: This is a destructive rollback for reverting the migration. It drops
-- the canonical name_ar/name_en columns and indexes. Do NOT run this unless you
-- intend to abandon the canonical schema (the Search category API and the
-- server.js seed require name_ar/name_en). The legacy `name` column is retained.

-- STEP 1: Backfill legacy `name` column from canonical columns.
UPDATE categories SET name = COALESCE(name_ar, name) WHERE name IS NULL OR name = '';

-- STEP 2: Drop canonical columns (SQLite 3.35+ supports DROP COLUMN).
-- NOTE: If the migration was fully applied, name_ar/name_en exist.
ALTER TABLE categories DROP COLUMN name_ar;
ALTER TABLE categories DROP COLUMN name_en;

-- STEP 3: Drop canonical indexes.
DROP INDEX IF EXISTS idx_categories_name_ar;
DROP INDEX IF EXISTS idx_categories_name_en;

-- STEP 4: Verify schema.
PRAGMA table_info(categories);