# Discovery Database Remediation — Phase 17.1A

**Date:** 2026-08-15

---

## Problem

The original `migrations/create_ad_discovery.sql` assumed a greenfield database
and collided with the pre-existing legacy `ad_sources` table
(`id, name, api_url, status`). The migration's `CREATE INDEX ... ON
ad_sources(is_active)` and `INSERT ... INTO ad_sources (source_key, ...)`
referenced columns that did not exist, causing the whole `db.exec()` batch to
abort and leaving `ad_index`, `ad_search_logs`, and `ad_recovery_events`
uncreated.

---

## Solution

A new **collision-safe, additive** migration `create_ad_discovery_v2.sql` was
created. Key changes:

1. The compliant source registry now uses **`discovery_ad_sources`** instead of
   `ad_sources`, avoiding the legacy table entirely.
2. All `CREATE TABLE` / `CREATE INDEX` statements use `IF NOT EXISTS`.
3. The legacy `ad_sources` table is left **untouched** (no data loss).

---

## Migration Runner

`apply-discovery-schema.js`:

- Reads `migrations/create_ad_discovery_v2.sql`.
- Executes it atomically via `db.exec(sql)` (the v2 file is collision-safe).
- Verifies all four required tables exist afterward.
- Throws (and `process.exit(1)` at startup) if any table is missing.

---

## Resulting Schema

| Table | Purpose |
|-------|---------|
| `ad_index` | unified, normalized advertisement index |
| `discovery_ad_sources` | compliant legal source registry |
| `ad_search_logs` | search analytics |
| `ad_recovery_events` | recovery analytics + feedback |

---

## Verification

```
Discovery schema applied successfully: {"applied":true,"tables":["ad_index","ad_search_logs","ad_recovery_events","discovery_ad_sources"]}
Verification: {"ad_index":true,"ad_search_logs":true,"ad_recovery_events":true,"discovery_ad_sources":true}
```

- Legacy `ad_sources` table preserved (8 rows intact).
- `discovery_ad_sources` seeded with 4 legal sources.
- `syncFromMarketplace()` materialized 213 records into `ad_index`.

---

## No Data Loss Guarantee

- No `DROP TABLE` statements.
- No `ALTER TABLE` on the legacy `ad_sources`.
- All new tables are additive.