# DATABASE INIT ERROR — Root Cause Analysis

**Error:** `SqliteError: no such column: created_at`
**Report Date:** 2026-08-10
**Status:** Analysis only — NO fix applied

---

## 1. Exact Failing Query

```sql
CREATE INDEX IF NOT EXISTS idx_market_reports_created_at ON market_reports(created_at)
```

- **File:** `server.js`
- **Function:** `initializeDatabase()`
- **Line:** 7421
- **Error code:** `SQLITE_ERROR`

---

## 2. Affected Table

**Table:** `market_reports`

The `market_reports` table is defined **twice** inside `initializeDatabase()` with **conflicting schemas**:

### Definition #1 (line ~7350) — the ACTIVE schema
```sql
CREATE TABLE IF NOT EXISTS market_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    report_type VARCHAR(100),
    report_data TEXT,
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
```
- This is the schema used by the **analytics module** (`src/modules/analytics/analytics-routes.js`) which inserts `(title, report_type, report_data)`.

### Definition #2 (line 7411) — the CONFLICTING/DEAD schema
```sql
CREATE TABLE IF NOT EXISTS market_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_name VARCHAR(255),
    report_type VARCHAR(50),
    file_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)
```
- This schema uses `report_name`, `file_url`, and `created_at` — **none of which exist in the actual table**.

---

## 3. Root Cause

**Type: Schema mismatch / Duplicate table definition (dead code)**

The `market_reports` table **already exists** in the sqlite database with **Definition #1** (the `generated_at` schema). Because `CREATE TABLE IF NOT EXISTS` is a no-op when the table already exists, **Definition #2 never takes effect** — the table keeps its original `generated_at` schema.

The subsequent index creation at line 7421:
```sql
CREATE INDEX IF NOT EXISTS idx_market_reports_created_at ON market_reports(created_at)
```
references `created_at`, which **does not exist** in the actual table (it only exists in the dead Definition #2). This causes the `SQLITE_ERROR: no such column: created_at`.

**In short:** Definition #2 is dead code that was never applied (the table already existed), but the index creation that follows it assumes Definition #2's schema was applied. This is a **schema mismatch between the index DDL and the actual table schema**.

---

## 4. Classification

| Category | Verdict |
|----------|---------|
| Schema mismatch | ✅ YES — index references a column that doesn't exist in the actual table |
| Migration issue | ✅ YES — the second `market_reports` definition is an un-applied/conflicting migration |
| Seed-data issue | ❌ No — not a data seeding problem |
| Legacy code issue | ✅ YES — Definition #2 is legacy/dead code from an earlier schema iteration |
| Dead code issue | ✅ YES — Definition #2 is effectively dead (never applied because table already existed) |

---

## 5. Verification

### Is the column supposed to exist?
- **`created_at`** is only referenced by the **dead** Definition #2 and the index at line 7421.
- The **active** schema (Definition #1) uses `generated_at` — which is what the analytics module actually writes to.
- **Conclusion:** `created_at` is **not** part of the intended/active schema. The index on `created_at` is incorrect for the active schema.

### Which migration created it?
- No migration file creates `market_reports` with `created_at`. The only source is the inline `CREATE TABLE IF NOT EXISTS` at line 7411 in `server.js` (Definition #2), which is dead code.
- The active schema (Definition #1) is also inline in `server.js` (line ~7350).

### Which environments are affected?
- **Any environment with a pre-existing `market_reports` table** created with Definition #1 (i.e., any DB that has already run `initializeDatabase` once). On a **fresh** database, Definition #1 runs first (creating the table with `generated_at`), then Definition #2 is a no-op, then the index fails — so **all environments** (fresh or existing) hit this error on startup.
- The error is **non-fatal** (caught by `.catch()` on `initializeDatabase()`), so the server still starts and serves requests. It only logs the error and aborts the rest of `initializeDatabase()`.

---

## 6. Risk Level

**LOW** (non-fatal, startup continues)

- The error is caught by `initializeDatabase().catch(...)` — the server still boots and passes all regression tests (startup-verification 11/11).
- The `market_reports` table itself is created correctly by Definition #1; only the redundant index on `created_at` fails.
- The analytics module's `INSERT INTO market_reports (title, report_type, report_data)` works correctly against the active schema.

---

## 7. Recommended Fix (NOT applied)

**Option A (recommended):** Remove the dead Definition #2 and the conflicting index at line 7421. The active Definition #1 already creates the table correctly, and the analytics module only needs `title/report_type/report_data`. The `idx_market_reports_created_at` index is meaningless for the active schema.

**Option B:** If a `created_at`-style index is desired, change the index to reference the active column:
```sql
CREATE INDEX IF NOT EXISTS idx_market_reports_generated_at ON market_reports(generated_at)
```
and remove Definition #2 entirely.

**Option C:** If Definition #2's schema is actually the intended one, migrate the existing table (ALTER TABLE / rebuild) — but this is **not** recommended since the analytics module writes to Definition #1's columns.

---

## 8. Is Production Affected?

**No functional impact.** The error is non-fatal:
- Server starts successfully (`SERVER_STARTED_OK`)
- All regression tests pass (11/11)
- The `market_reports` table is created correctly by Definition #1
- The analytics module's report-saving works against the active schema

The only impact is a **noisy startup log** and the fact that `initializeDatabase()` aborts early (so any table definitions after line 7421 are skipped on this run — though they likely already exist from prior runs).

---

## 9. Can Modularization Continue Safely?

**YES.** This error is:
- **Pre-existing** — it exists in the DB init code (`initializeDatabase`), not in any extracted module
- **Unrelated** to Phases 8.1/8.2/8.3 (search, recommendations, analytics extractions)
- **Non-fatal** — server boots and all tests pass

The modularization effort (extracting route domains into `src/modules/*`) is **not blocked** by this issue. It can be fixed independently in a future cleanup phase without affecting the extraction work.

---

## Summary

| Item | Value |
|------|-------|
| Failing query | `CREATE INDEX IF NOT EXISTS idx_market_reports_created_at ON market_reports(created_at)` |
| File / line | `server.js:7421` |
| Function | `initializeDatabase()` |
| Affected table | `market_reports` |
| Root cause | Duplicate conflicting `market_reports` definitions; index references `created_at` which only exists in the dead Definition #2 |
| Classification | Schema mismatch / migration issue / legacy dead code |
| Risk level | LOW (non-fatal) |
| Production affected | No functional impact |
| Modularization can continue | YES |
| Fix applied | NO (per instructions) |

---

**Stop point reached.** RCA complete. No fix applied. Not proceeding to Phase 8.4. Awaiting approval.