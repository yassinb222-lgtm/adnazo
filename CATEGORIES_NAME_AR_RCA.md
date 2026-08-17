# DATABASE SCHEMA RCA — categories.name_ar

**Error:** `SqliteError: no such column: name_ar`
**Report Date:** 2026-08-10
**Status:** Analysis only — NO fix applied

---

## 1. Exact Failing Query

```sql
INSERT INTO categories (name_ar, name_en, icon, description, is_active)
VALUES ($1, $2, $3, $4, $5)
```

- **File:** `server.js`
- **Function:** `initializeDatabase()`
- **Line:** ~7063 (varies slightly after extractions)
- **Error code:** `SQLITE_ERROR`
- **Module:** none (core `initializeDatabase()` bootstrap, not an extracted module)

---

## 2. Affected Table

**Table:** `categories`

### Current Schema (actual table in the sqlite DB)
The `categories` table in the existing `adsmarket.db` was created by a **legacy migration** that used a **`name`** column (not `name_ar`/`name_en`). Evidence:
- `migrations/reference_data.sql` — `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR, icon VARCHAR, ...)` and seeds `INSERT OR IGNORE INTO categories (name, icon)`
- `migrations/create_categories_table.sql` — different legacy schema (`id SERIAL PRIMARY KEY, ...`)
- `migrations/seed_categories_extended.sql` / `seed_marketplace_data.sql` — `INSERT OR IGNORE INTO categories (name, icon)`, relying on the `name` column

### Expected Schema (what server.js seed expects)
```sql
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    icon VARCHAR(10),
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
```
This is defined in `server.js` `initializeDatabase()` (~line 7009) and also matches `migrations/create_categories.sql`.

---

## 3. Conflicting Definitions Found

| Source | Schema Columns | Notes |
|--------|---------------|-------|
| `server.js` `initializeDatabase()` (~line 7009) | `id, name_ar, name_en, icon, description, is_active, created_at` | The **expected** schema; seed uses `name_ar` |
| `migrations/create_categories.sql` | `id, name_ar, name_en, icon, description, is_active` | Matches server.js (uses `name_ar`) |
| `migrations/reference_data.sql` | `id, name, icon` (+ others) | **Legacy** — uses `name` column |
| `migrations/create_categories_table.sql` | `id SERIAL, ...` | **Legacy** — different schema |
| `migrations/seed_categories_extended.sql` | seeds `(name, icon)` | **Legacy** — uses `name` column |
| `migrations/seed_marketplace_data.sql` | seeds `(name, icon)` | **Legacy** — uses `name` column |
| `migrations/create_moroccan_categories.sql` | seeds `(name_ar, name_en, icon, description, is_active, parent_id)` | Uses `name_ar` |
| `migrations/create_product_categories_hierarchy.sql` | seeds `(name_ar, name_en, icon, description, is_active, parent_id)` | Uses `name_ar` |

---

## 4. Root Cause

**Type: Schema mismatch / Legacy migration conflict**

The `categories` table **already exists** in the sqlite database with a **legacy schema** that uses the **`name`** column (created by `reference_data.sql`/`create_categories_table.sql`/`seed_categories_extended.sql`). The `name_ar`-based schema in `server.js` `initializeDatabase()` is defined with `CREATE TABLE IF NOT EXISTS`, which is a **no-op** because the table already exists — so the table keeps its legacy `name` schema.

The subsequent seed query:
```sql
INSERT INTO categories (name_ar, name_en, icon, description, is_active) VALUES (...)
```
references `name_ar`, which **does not exist** in the actual (legacy) table → `SQLITE_ERROR: no such column: name_ar`.

**In short:** There are two incompatible `categories` schemas in the codebase. The legacy migrations created the table with `name`; server.js (and the newer category migrations) expect `name_ar`/`name_en`. The table already exists in the DB with the legacy schema, so the newer `CREATE TABLE IF NOT EXISTS` never applies, and the seed fails.

---

## 5. Classification

| Category | Verdict |
|----------|---------|
| Schema mismatch | ✅ YES — seed expects `name_ar`; table has `name` |
| Migration issue | ✅ YES — legacy migrations conflict with newer ones |
| Dead code | ⚠️ Partially — the legacy `name`-based seed scripts are effectively dead/conflicting |
| Seed issue | ✅ YES — the server.js seed targets a column that doesn't exist in the actual table |
| Production risk | ⚠️ LOW (non-fatal) — server still starts; only the category seed aborts `initializeDatabase()` early |

---

## 6. Verification

### Should `name_ar` exist?
- **Yes** — the newer/canonical schema (server.js + `create_categories.sql` + `create_moroccan_categories.sql` + `create_product_categories_hierarchy.sql`) all use `name_ar`/`name_en`. The `name`-based schema is the **legacy** one.
- **Conclusion:** `name_ar` is the intended column. The legacy `name`-based schema is obsolete.

### Which migration created the current table?
- The actual table was created by one of the **legacy** migrations using `name`: `reference_data.sql`, `create_categories_table.sql`, or `seed_categories_extended.sql`. These pre-date the `name_ar`-based schema.

### Which environments are affected?
- **Existing databases** where the `categories` table was already created with the legacy `name` schema. On a **fresh** database, the order of `CREATE TABLE IF NOT EXISTS` matters — if `server.js` runs first, it creates the `name_ar` schema and the seed works; if a legacy migration runs first, it creates the `name` schema and the seed fails. The local dev DB has the legacy `name` schema, so the seed fails on every startup.

---

## 7. Risk Assessment

**LOW** (non-fatal)

- The error is caught by `initializeDatabase().catch(...)` — the server still boots and serves requests.
- All regression tests pass (11/11).
- The `categories` table itself exists (with the legacy `name` schema), so category-related reads may still work, but the `name_ar`-based seeding and any `name_ar`-based queries fail.
- The error aborts `initializeDatabase()` early, so any table/seed definitions after line ~7063 are skipped on this run (though they likely already exist from prior runs).

---

## 8. Recommended Fix (NOT applied)

**Option A (recommended):** Harmonize the `categories` schema. Since the canonical schema uses `name_ar`/`name_en`, migrate the existing legacy table:
1. Recreate `categories` with the canonical `name_ar`/`name_en` schema (or `ALTER TABLE` to add `name_ar`/`name_en` and drop `name`).
2. Remove/neutralize the legacy `name`-based migration/seed scripts (`reference_data.sql` categories section, `create_categories_table.sql`, `seed_categories_extended.sql` categories section, `seed_marketplace_data.sql` categories section) to prevent future conflicts.

**Option B:** If the legacy `name` schema is the intended one, change the server.js seed and the newer category migrations to use `name` instead of `name_ar`/`name_en` — **not recommended** (the newer schema is more complete with Arabic/English names).

**Option C:** Add a migration guard that checks the existing `categories` schema (via `PRAGMA table_info(categories)`) and adapts the seed to the actual columns — defensive but retains the conflict.

---

## 9. Is Production Affected?

**No functional impact** (non-fatal):
- Server starts successfully (`SERVER_STARTED_OK`)
- All regression tests pass (11/11)
- The `categories` table exists (legacy `name` schema); only the `name_ar`-based seed fails

**Warning:** If a deployment runs the legacy `name`-based migrations on a fresh DB before server.js, the same error will appear. The fix (Option A) is recommended before any new environment is provisioned.

---

## 10. Can Modularization Continue Safely?

**YES.** This error is:
- **Pre-existing** — it exists in the core `initializeDatabase()` bootstrap and legacy migrations, not in any extracted module
- **Unrelated** to Phases 8.1–8.5 (recommendations, search, analytics, communications, ads extractions)
- **Non-fatal** — server boots and all tests pass

The modularization effort (extracting route domains into `src/modules/*`) is **not blocked** by this issue. It can be fixed independently in a future cleanup phase without affecting the extraction work.

---

## Summary

| Item | Value |
|------|-------|
| Failing query | `INSERT INTO categories (name_ar, name_en, icon, description, is_active) VALUES (...)` |
| File / function | `server.js` / `initializeDatabase()` |
| Line | ~7063 |
| Affected table | `categories` |
| Current schema | `id, name, icon, ...` (legacy `name` column) |
| Expected schema | `id, name_ar, name_en, icon, description, is_active, created_at` |
| Root cause | Legacy `name`-based migrations created the table; server.js `CREATE TABLE IF NOT EXISTS` (name_ar) is a no-op; seed references missing `name_ar` |
| Classification | Schema mismatch / migration issue / seed issue |
| Risk level | LOW (non-fatal) |
| Production affected | No functional impact (seed fails, server boots) |
| Modularization can continue | YES |
| Fix applied | NO (per instructions) |

---

**Stop point reached.** RCA complete. No fix applied. Awaiting approval.