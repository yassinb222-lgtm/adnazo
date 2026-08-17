# Discovery Database Validation — Phase 17.1

**Date:** 2026-08-15

---

## Runtime Verification Method

Executed against the live SQLite database (`adsmarket.db`, WAL mode) via
`better-sqlite3`:

```
SELECT name FROM sqlite_master WHERE type='table' ...
```

---

## Results

| Table | Expected | Actual | Status |
|-------|----------|--------|--------|
| `ad_index` | exists | missing | ❌ FAIL |
| `ad_sources` | discovery schema | legacy schema | ❌ FAIL |
| `ad_search_logs` | exists | missing | ❌ FAIL |
| `ad_recovery_events` | exists | missing | ❌ FAIL |

---

## Schema Comparison

### Expected `ad_sources` (per `migrations/create_ad_discovery.sql`)

```
id, source_key, display_name, category, api_url, attribution,
access_status, rate_limit_per_min, is_active, created_at
```

### Actual `ad_sources` (per legacy `migrations/create_ad_sources_table.sql`)

```
id, name, api_url, status
```

The legacy table exists with 8 rows. The discovery migration's
`INSERT OR IGNORE INTO ad_sources (source_key, display_name, ...)` and
`CREATE INDEX ... ON ad_sources(is_active)` statements reference columns that
do not exist in this legacy table.

---

## Root Cause Analysis

1. **Migration is never applied at startup.** `db.js` opens the database but
   does not run any discovery migration. There is no `apply-discovery-*.js`
   script and no `server.js` startup hook.

2. **Lazy `ensureSchema()` is fragile.** `src/modules/discovery/discovery-routes.js`
   runs the full migration file inside `db.exec(sql)` only if `ad_index` is
   missing. When it runs:
   - `CREATE TABLE IF NOT EXISTS ad_index` succeeds,
   - `CREATE TABLE IF NOT EXISTS ad_sources` is skipped (table exists),
   - `CREATE INDEX ... ON ad_sources(is_active)` throws because the legacy
     table has no `is_active` column,
   - the entire `db.exec()` aborts,
   - any tables created before the failure (potentially `ad_index`) are rolled
     back because better-sqlite3 `exec` wraps the batch in a transaction.

   The result is that none of the new tables persist.

3. **`syncFromMarketplace()` is never called.** Even a successful migration
   would leave `ad_index` empty because no code invokes
   `AdIndexService.syncFromMarketplace()` on boot.

---

## Impact

- `/api/discovery/search` → HTTP 500 (`no such table: ad_index`)
- `/api/discovery/recover` → HTTP 500
- `/api/discovery/analytics` → all-zero/empty
- Discovery page facets (platforms) → degraded (falls back to compliance report)
- No discovery data is ever available to end users

---

## Remediation Recommendations

1. Rename the discovery source table to avoid collision (e.g., `discovery_ad_sources`)
   OR add an explicit `ALTER TABLE` migration to evolve the legacy `ad_sources`.
2. Split the migration into independent, individually-committed statements.
3. Add a startup migration runner (or a dedicated `apply-discovery-schema.js`)
   that runs after `db.js` opens the database.
4. Invoke `index.syncFromMarketplace()` on server boot so `ad_index` is populated
   from `ads` and `stores`.

---

## Conclusion

**Database validation: FAIL.** The migration SQL is well-formed for greenfield
SQLite, but it was never run and is incompatible with the pre-existing
`ad_sources` table. The discovery read-model does not exist at runtime.