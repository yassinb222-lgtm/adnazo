-- categories-migration-v1.sql
-- Phase 8.6.2: Categories Schema Remediation
-- Resolves: SQLITE_ERROR: no such column: name_ar
-- Canonical schema: id, name_ar, name_en, icon, description, is_active
-- SCOPE: CATEGORIES ONLY.
-- SAFE: preserves data, supports existing + fresh installs, no data loss.

-- STEP 1: Add canonical columns (valid only on a legacy `name`-schema table).
-- NOTE: SQLite has no ADD COLUMN IF NOT EXISTS. For a re-runnable, idempotent
-- application use:  node apply-categories-migration-v1.js
-- (which checks PRAGMA table_info and only adds missing columns).
ALTER TABLE categories ADD COLUMN name_ar VARCHAR(100);
ALTER TABLE categories ADD COLUMN name_en VARCHAR(100);

-- STEP 2: Backfill canonical columns from legacy `name` column.
UPDATE categories SET name_ar = name WHERE name_ar IS NULL OR name_ar = '';
UPDATE categories SET name_en = name WHERE name_en IS NULL OR name_en = '';

-- STEP 3: Defensive — no NULL/empty canonical values.
UPDATE categories SET name_ar = 'غير محدد' WHERE name_ar IS NULL OR name_ar = '';
UPDATE categories SET name_en = 'Uncategorized' WHERE name_en IS NULL OR name_en = '';

-- STEP 4: Create canonical indexes.
CREATE INDEX IF NOT EXISTS idx_categories_name_ar ON categories(name_ar);
CREATE INDEX IF NOT EXISTS idx_categories_name_en ON categories(name_en);

-- STEP 5: Verify schema.
PRAGMA table_info(categories);