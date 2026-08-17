# Discovery MVP Verification Report — Phase 17.1

**Date:** 2026-08-15
**Auditor:** Automated Verification Audit
**Scope:** Phase 17.1 Discovery MVP (Adnazo)

---

## Executive Summary

The Phase 17.1 Discovery MVP is **partially implemented**. The pure business logic
(compliance, AI query parser, ad recovery engine, normalization) is complete and
fully unit-tested (209/209 assertions pass). However, the **runtime integration is
broken**: the discovery database tables were never created in the live SQLite
database, no data is ever materialized into the index, and the mobile screens are
orphaned (not wired into any navigation or entry point).

**Verification Score: 55 / 100**

---

## 1. File Existence

| File | Exists | Status |
|------|--------|--------|
| migrations/create_ad_discovery.sql | ✅ | Present |
| src/compliance/discovery-compliance.js | ✅ | Present |
| src/discovery/sqlite-adapter.js | ✅ | Present |
| src/discovery/discovery-analytics.js | ✅ | Present |
| src/discovery/ad-index-service.js | ✅ | Present |
| src/discovery/ad-recovery-engine.js | ✅ | Present |
| src/ai/ad-discovery-assistant.js | ✅ | Present |
| src/modules/discovery/discovery-routes.js | ✅ | Present |
| discover.html | ✅ | Present |
| src/components/DiscoverAdsScreen.jsx | ✅ | Present |
| src/components/AdRecoveryScreen.jsx | ✅ | Present |
| src/components/SearchResultScreen.jsx | ✅ | Present |
| test/discovery-mvp-tests.js | ✅ | Present |

**Result: PASS** — all 13 planned files exist.

---

## 2. Route Registration & Mounting

`server.js` contains:

```js
const discoveryRoutes = require('./src/modules/discovery/discovery-routes');
app.get("/discover", (req, res) => { res.sendFile(path.join(__dirname, "discover.html")); });
app.use('/api', discoveryRoutes);
```

The discovery router registers these endpoints (mounted at `/api`):

- `GET  /api/discovery/search`
- `POST /api/discovery/recover`
- `GET  /api/discovery/ad/:id`
- `GET  /api/discovery/trending`
- `GET  /api/discovery/categories`
- `GET  /api/discovery/platforms`
- `GET  /api/discovery/sources`
- `GET  /api/discovery/analytics`

**Result: PASS** — routes are registered and mounted. The `/discover` page is served.

---

## 3. Database Migrations & Tables

**Result: FAIL (CRITICAL)**

Runtime verification against `adsmarket.db`:

| Table | Expected | Actual |
|-------|----------|--------|
| ad_index | present | ❌ MISSING |
| ad_sources | discovery schema | ⚠️ LEGACY schema (`id, name, api_url, status`) |
| ad_search_logs | present | ❌ MISSING |
| ad_recovery_events | present | ❌ MISSING |

Root causes:

1. **No migration runner.** `migrations/create_ad_discovery.sql` is only executed
   lazily inside `ensureSchema()` in `discovery-routes.js`, which runs on the first
   API request. There is no `apply-*.js` script and no startup hook that runs it.

2. **Legacy `ad_sources` collision.** The pre-existing `ad_sources` table (from
   `migrations/create_ad_sources_table.sql`) has columns `(id, name, api_url, status)`.
   The discovery migration attempts:
   - `CREATE INDEX ... ON ad_sources(is_active)` → **fails** (no `is_active` column)
   - `INSERT OR IGNORE INTO ad_sources (source_key, display_name, ...)` → **fails**
     (no such columns)

   Because `ensureSchema()` runs the whole migration via a single `db.exec(sql)`,
   the failure aborts the migration, leaving `ad_index`, `ad_search_logs`, and
   `ad_recovery_events` uncreated.

3. **No data materialization.** `AdIndexService.syncFromMarketplace()` is defined but
   **never invoked** anywhere in the codebase. Even if the tables existed, the index
   would remain empty.

---

## 4. Discovery Search (Real Data)

**Result: FAIL**

`GET /api/discovery/search` calls `index.search(...)`, which issues
`SELECT ... FROM ad_index`. Since `ad_index` does not exist, the query throws
`no such table: ad_index`, and the route returns HTTP 500.

There is no real data to search because `syncFromMarketplace()` is never called.

---

## 5. AI Query Parser

**Result: PASS**

`src/ai/ad-discovery-assistant.js` is a deterministic, dependency-free NLU that
converts natural language into structured filters. Verified via tests:

- `"I saw a men's black jacket ad in Nador on Facebook last week"` →
  `{ country: "Morocco", city: "Nador", category: "Fashion", gender: "Men", keyword: "black jacket", platform: "meta", date_range: "last_7_days" }`
- City→country resolution, gender/date/platform/category extraction all correct.
- Returns valid structured output with `intent` field.

---

## 6. Ad Recovery Engine

**Result: PASS**

`src/discovery/ad-recovery-engine.js` implements fuzzy (Levenshtein), keyword,
category, location, gender, platform, and date scoring. Verified via tests:
matching ads score > 50, unrelated ads score < 20, ranking is deterministic and
sorted descending by score.

---

## 7. Analytics Events

**Result: FAIL (runtime)**

`DiscoveryAnalytics.trackSearch()` and `trackRecoveryEvent()` are correctly
implemented and unit-tested with an in-memory adapter. However, at runtime they
write to `ad_search_logs` and `ad_recovery_events`, which **do not exist**. The
writes are wrapped in `_safe()` and silently no-op, so no analytics are persisted.

---

## 8. Mobile Screens

**Result: FAIL**

The three mobile screens exist as `.jsx` files but are **orphaned**:

- `src/components/DiscoverAdsScreen.jsx`
- `src/components/AdRecoveryScreen.jsx`
- `src/components/SearchResultScreen.jsx`

A repository-wide search for `DiscoverAdsScreen`, `AdRecoveryScreen`, and
`SearchResultScreen` returned **zero references**. They are not imported, not
registered in any router, and not reachable from any navigation. The web
`discover.html` page is the only reachable discovery surface.

---

## 9. Compliance Layer

**Result: PASS**

`src/compliance/discovery-compliance.js` correctly:
- Maintains a legal-only source allow-list (`adnazo`, `adnazo_store`, `meta`, `google`).
- Rejects unknown/illegal sources (e.g., `scrape`, `tiktok`).
- Enforces attribution requirements and rate limits (meta 60/min, google 30/min).
- Strips credential-like fields (`api_key`, `access_token`, `scraped_from`).

---

## 10. Breaking Changes

**Result: WARNING**

No existing marketplace routes were removed or shadowed. The discovery routes are
additive. However, the **`ad_sources` schema collision** is a latent breaking
hazard: the discovery migration assumes a new `ad_sources` schema that conflicts
with the legacy table. If the migration were ever run against a database that
already has the legacy `ad_sources` table, it would fail (as it does now).

---

## Summary

| # | Check | Result |
|---|-------|--------|
| 1 | All files exist | ✅ PASS |
| 2 | Routes mounted & reachable | ✅ PASS |
| 3 | Database tables created | ❌ FAIL |
| 4 | Search works with real data | ❌ FAIL |
| 5 | AI parser valid output | ✅ PASS |
| 6 | Recovery engine ranked results | ✅ PASS |
| 7 | Analytics events written | ❌ FAIL |
| 8 | Mobile screens connected | ❌ FAIL |
| 9 | Compliance prevents unsupported sources | ✅ PASS |
| 10 | No breaking changes | ⚠️ WARNING |

**Working features:** compliance layer, AI query parser, ad recovery engine,
normalization, route registration, web discover page.

**Broken features:** database schema creation, search (no data), analytics
persistence, mobile screen navigation.

**Missing integrations:** migration runner, `syncFromMarketplace()` startup hook,
mobile screen wiring.

**Recommended next phase:** Phase 17.2 — Runtime Integration Remediation.