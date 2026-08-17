/**
 * apply-categories-migration-v1.js
 * Phase 8.6.2 — Categories Schema Remediation (SAFE FIX)
 *
 * Resolves: SQLITE_ERROR: no such column: name_ar
 *
 * Canonical `categories` schema:
 *   id, name_ar, name_en, icon, description, is_active, created_at
 *
 * This runner is IDEMPOTENT and SAFE:
 *   - Inspects the existing table via PRAGMA table_info before altering.
 *   - Only adds canonical name_ar/name_en if missing (SQLite has no
 *     ADD COLUMN IF NOT EXISTS).
 *   - Backfills new columns from legacy `name` (no data loss).
 *   - Retains legacy `name` column for backward compatibility.
 *   - Works on existing + fresh installs with zero downtime.
 *
 * Scope: CATEGORIES ONLY.
 */
const { db } = require('./db');

const TABLE = 'categories';

function columnExists(table, column) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    return cols.some(c => c.name === column);
}

function addColumnIfMissing(table, column, definition) {
    if (!columnExists(table, column)) {
        db.exec(`ALTER TABLE ${TABLE} ADD COLUMN ${column} ${definition}`);
        console.log(`  + Added column ${TABLE}.${column}`);
        return true;
    }
    console.log(`  = Column ${TABLE}.${column} already exists (no-op)`);
    return false;
}

console.log('=== Categories Schema Remediation (v1) ===');
console.log('Current columns:', db.prepare(`PRAGMA table_info(${TABLE})`).all().map(c => c.name).join(', '));

// STEP 1: Add canonical columns (idempotent)
// The legacy `name`-schema table only had id, name, icon. The canonical schema
// (server.js) requires name_ar, name_en, icon, description, is_active, created_at.
// Add all missing canonical columns so the server.js seed INSERT succeeds even
// on an existing install whose categories table was empty.
const addedAr = addColumnIfMissing(TABLE, 'name_ar', 'VARCHAR(100)');
const addedEn = addColumnIfMissing(TABLE, 'name_en', 'VARCHAR(100)');
const addedDesc = addColumnIfMissing(TABLE, 'description', 'TEXT');
const addedActive = addColumnIfMissing(TABLE, 'is_active', 'BOOLEAN DEFAULT 1');
// SQLite forbids non-constant defaults (e.g. CURRENT_TIMESTAMP) in ADD COLUMN,
// so created_at is added nullable without a default; new rows via the canonical
// CREATE TABLE get the CURRENT_TIMESTAMP default on fresh installs.
const addedCreated = addColumnIfMissing(TABLE, 'created_at', 'TIMESTAMP');

// STEP 2: Backfill canonical columns from legacy `name` column
if (columnExists(TABLE, 'name')) {
    db.exec(`UPDATE ${TABLE} SET name_ar = name WHERE name_ar IS NULL OR name_ar = ''`);
    db.exec(`UPDATE ${TABLE} SET name_en = name WHERE name_en IS NULL OR name_en = ''`);
    console.log('  + Backfilled name_ar/name_en from legacy name column');
} else {
    console.log('  = No legacy `name` column; canonical schema already in place');
}

// STEP 3: Defensive — no NULL/empty canonical values
db.exec(`UPDATE ${TABLE} SET name_ar = 'غير محدد' WHERE name_ar IS NULL OR name_ar = ''`);
db.exec(`UPDATE ${TABLE} SET name_en = 'Uncategorized' WHERE name_en IS NULL OR name_en = ''`);
console.log('  + Ensured no NULL/empty name_ar/name_en values');

// Ensure is_active has a value (default 1) for any rows added before the column existed.
if (columnExists(TABLE, 'is_active')) {
    db.exec(`UPDATE ${TABLE} SET is_active = 1 WHERE is_active IS NULL`);
}

// STEP 4: Create canonical indexes (idempotent)
db.exec(`CREATE INDEX IF NOT EXISTS idx_categories_name_ar ON ${TABLE}(name_ar)`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_categories_name_en ON ${TABLE}(name_en)`);
console.log('  + Ensured canonical indexes');

// STEP 5: Verify final schema
console.log('Final columns:', db.prepare(`PRAGMA table_info(${TABLE})`).all().map(c => c.name).join(', '));
console.log('Row count:', db.prepare(`SELECT COUNT(*) AS c FROM ${TABLE}`).get().c);
console.log('=== Categories Schema Remediation complete (idempotent, safe) ===');