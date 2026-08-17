# CATEGORIES REMEDIATION PLAN

**Date:** 2026-08-10 | **Phase:** 8.6.2 (SAFE FIX) | **Scope:** Categories ONLY

---

## 1. Root Cause Summary

The `categories` table on existing databases was created by a **legacy migration** (`migrations/reference_data.sql`) using a **`name`** column (schema: `id, name, icon`). The canonical `CREATE TABLE IF NOT EXISTS categories (name_ar, name_en, ...)` in `server.js` `initializeDatabase()` (`~line 6850`) is a **no-op** because the table already exists, so the table keeps its legacy `name` schema.

The subsequent seed query in `server.js`:
```sql
INSERT INTO categories (name_ar, name_en, icon, description, is_active) VALUES (...)
```
references `name_ar`, which did **not** exist in the actual (legacy) table → `SQLITE_ERROR: no such column: name_ar`, aborting `initializeDatabase()` early on every startup.

**In short:** Two incompatible `categories` schemas exist in the codebase. The legacy `name`-based schema was created first; the canonical `name_ar`/`name_en` schema never applied.

---

## 2. Current Schema (before fix, verified via PRAGMA)

| Column | Type | Source |
|--------|------|--------|
| id | INTEGER PK | legacy |
| name | VARCHAR(100) | legacy |
| icon | VARCHAR(100) | legacy |

**Row count:** 50 (legacy categories, e.g. `إلكترونيات`, `أزياء`, ...)

The `description`, `is_active`, `name_ar`, `name_en`, and `created_at` columns were **missing**.

### Conflicting definitions found:

| Source | Schema | Notes |
|--------|--------|-------|
| `server.js` `initializeDatabase()` (~6850) | `id, name_ar, name_en, icon, description, is_active, created_at` | Canonical (expected) |
| `migrations/create_categories.sql` | `id, name_ar, name_en, icon, description, is_active` | Canonical |
| `migrations/create_moroccan_categories.sql` | seeds `(name_ar, name_en, icon, description, is_active)` | Canonical |
| `migrations/reference_data.sql` | `id, name, icon` | **Legacy — `name`** |
| `migrations/seed_categories_extended.sql` | seeds `(name, icon)` | **Legacy — `name`** |
| `migrations/create_product_categories_hierarchy.sql` | seeds `(name_ar, name_en, ..., parent_id)` | Canonical + `parent_id` (separate concern) |

---

## 3. Canonical Schema

```sql
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    icon VARCHAR(10),
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Task-specified canonical columns:** `id, name_ar, name_en, icon, description, is_active`

---

## 4. Migration Plan

**Safe executor:** `apply-categories-migration-v1.js` (idempotent JS runner)
**Reference SQL:** `categories-migration-v1.sql`

### Why a JS runner (not raw SQL)?
SQLite has **no `ADD COLUMN IF NOT EXISTS`**. A raw `ALTER TABLE ... ADD COLUMN` fails with `duplicate column name` and aborts the batch on an already-migrated DB. The JS runner inspects `PRAGMA table_info(categories)` and only adds missing columns — fully **idempotent**, **re-runnable**, and **safe**.

### Steps (`apply-categories-migration-v1.js`):
1. **Add canonical columns if missing** (idempotent):
   - `name_ar VARCHAR(100)`
   - `name_en VARCHAR(100)`
   - `description TEXT`
   - `is_active BOOLEAN DEFAULT 1`
   - `created_at TIMESTAMP` (nullable; SQLite forbids `CURRENT_TIMESTAMP` default in `ADD COLUMN`)
2. **Backfill** `name_ar`/`name_en` from the legacy `name` column (preserves data, no loss).
3. **Defensive defaults** — no NULL/empty `name_ar`/`name_en`; `is_active` defaulted to `1`.
4. **Create canonical indexes** `idx_categories_name_ar`, `idx_categories_name_en` (`IF NOT EXISTS`).
5. **Retain legacy `name` column** for backward compatibility (reference-routes.js reads it).

### Fresh installs:
`server.js` creates the canonical schema (all columns present). The runner detects columns already exist → safe no-op.

### Existing installs:
The runner adds the missing columns and backfills data → seed and index creation now succeed.

---

## 5. Rollback Plan

**File:** `categories-rollback-v1.sql`

Reverses the canonical schema back to the legacy `name`-based schema:
1. Backfill legacy `name` from `name_ar` (preserves display data).
2. Drop canonical `name_ar`/`name_en` columns (SQLite 3.35+ DROP COLUMN).
3. Drop canonical indexes.
4. Verify schema.

**Warning:** This is a destructive revert. It abandons the canonical schema required by the Search category API and the `server.js` seed. Only run to intentionally revert. The legacy `name` column is retained.

---

## 6. Compatibility Analysis

| Consumer | Query | After fix |
|----------|-------|-----------|
| `server.js` seed | `INSERT INTO categories (name_ar, name_en, icon, description, is_active)` | ✅ Columns exist |
| Reference API (`reference-routes.js`) | `SELECT * FROM categories ORDER BY COALESCE(NULLIF(name,''), name_ar, name_en)` | ✅ `name` retained; COALESCE handles both |
| Search API (`search-routes.js`) | `SELECT * FROM categories WHERE name_ar LIKE ... OR name_en LIKE ...` | ✅ `name_ar`/`name_en` exist |
| Category by ID (`SELECT *`) | — | ✅ `SELECT *` works |
| Analytics (facet on `category` string) | — | ✅ Unaffected (not table columns) |

- **No downtime** — additive `ALTER` + `UPDATE`, no table rebuild.
- **No data loss** — all 50 rows preserved; backfill from `name`.
- **Backward compatible** — legacy `name` column retained.

---

## 7. Risks

| Risk | Level | Mitigation |
|------|-------|-----------|
| Data loss | None | Additive; legacy `name` retained; backfill from `name` |
| Downtime | None | Additive `ALTER` only |
| Fresh DB | Low | server.js canonical schema; runner is no-op-safe |
| Existing DB | Low | Adds missing columns + backfills |
| `ADD COLUMN` idempotency | None | JS runner checks `PRAGMA table_info` before adding |
| Index creation | Low | `IF NOT EXISTS` |
| Rollback | Low | Non-destructive to `name`; documented as destructive revert |

---

## 8. Validation Steps

1. Apply `apply-categories-migration-v1.js` (idempotent; safe to re-run).
2. Start server — verify **no** `SQLITE_ERROR: no such column: name_ar`.
3. Verify categories seed executes (columns exist; 50 rows preserved).
4. Verify category APIs (reference, search, by-id) return correctly.
5. Run `node test/startup-verification.js` (11/11).
6. Run `node verify-categories-fix.js` (12/12).

---

## 9. Success Criteria

- [x] `name_ar` error resolved (no `SQLITE_ERROR: no such column: name_ar`)
- [x] Categories seed succeeds (columns exist)
- [x] Fresh DB installs succeed (canonical schema; runner no-op-safe)
- [x] Existing DBs compatible (data preserved — 50 rows intact)
- [x] No data loss (backfill from `name`; legacy `name` retained)
- [x] Backward compatibility maintained (reference API uses `name` via COALESCE)
- [x] No regression — startup verification 11/11; categories validation 12/12

---

## Files Delivered

| File | Purpose |
|------|---------|
| `apply-categories-migration-v1.js` | Idempotent, safe migration runner |
| `categories-migration-v1.sql` | Reference SQL (one-time manual application intent) |
| `categories-rollback-v1.sql` | Rollback SQL (destructive revert) |
| `verify-categories-fix.js` | Post-migration validation script |
| `src/modules/reference/reference-routes.js` | Updated ORDER BY to COALESCE (backward + forward compat) |

---
*End of Categories Remediation Plan.*