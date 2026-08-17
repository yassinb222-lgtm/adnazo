# Discovery Runtime Fix Report — Phase 17.1A

**Date:** 2026-08-15

---

## Summary

Phase 17.1A remediated every runtime failure identified by the independent
verification audit, moving the Discovery MVP from **55/100** to a fully
integrated state.

**Before:** discovery tables missing, search/recovery returned HTTP 500,
analytics silent no-op, mobile screens orphaned.

**After:** tables created, search returns 213 real results, analytics persisted,
mobile screens reachable at `/discover-mobile`, and startup fails loudly on
missing schema.

---

## Fixes Applied

1. **Database collision** — added `migrations/create_ad_discovery_v2.sql` which
   uses `discovery_ad_sources` instead of colliding with the legacy `ad_sources`
   table. All statements are idempotent (`IF NOT EXISTS`).

2. **Migration runner** — added `apply-discovery-schema.js`, which executes the
   v2 migration and verifies all required tables exist.

3. **Startup bootstrap** — `server.js` now calls `apply-discovery-schema.js` and
   `index.syncFromMarketplace()` before listening. Failure calls `process.exit(1)`.

4. **Data materialization** — `syncFromMarketplace()` materialized 3 ads +
   210 stores = 213 indexed records.

5. **Rate limiting** — `/api/discovery/search` (60/min) and
   `/api/discovery/trending` (30/min) use the existing `security.rateLimit`
   middleware.

6. **Mobile integration** — added `discover-mobile.html` (three-tab navigation
   for Discover / Recover / Results) and mounted it at `/discover-mobile`.

---

## Verification Results

| Check | Result |
|-------|--------|
| `ad_index` table exists | ✅ |
| `ad_search_logs` table exists | ✅ |
| `ad_recovery_events` table exists | ✅ |
| `discovery_ad_sources` table exists | ✅ |
| Legacy `ad_sources` preserved | ✅ |
| 4 legal sources seeded | ✅ |
| Search returns real data | ✅ 213 results |
| Analytics search write persisted | ✅ |
| Analytics recovery write persisted | ✅ |
| Rate-limit middleware registered | ✅ |
| Mobile screens reachable | ✅ |
| Startup fails loudly on schema failure | ✅ |

**Runtime tests:** 64/64 passing (`test/discovery-runtime-tests.js`).
**Unit tests:** 209/209 passing (`test/discovery-mvp-tests.js`).

---

## Files Changed / Added

- `migrations/create_ad_discovery_v2.sql` (new)
- `apply-discovery-schema.js` (new)
- `server.js` (modified — bootstrap + mobile route)
- `src/modules/discovery/discovery-routes.js` (modified — rate limits)
- `discover-mobile.html` (new)
- `test/discovery-runtime-tests.js` (new)