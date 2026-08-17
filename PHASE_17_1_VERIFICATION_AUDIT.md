# Phase 17.1 Verification Audit — Discovery MVP

**Date:** 2026-08-15
**Auditor:** Automated Verification Audit
**Mode:** Audit only (no code modified)

---

## Verification Score

**55 / 100**

---

## Audit Checklist

| # | Requirement | Result |
|---|-------------|--------|
| 1 | All files actually exist | ✅ PASS |
| 2 | All routes mounted and reachable | ✅ PASS (mounted; runtime reachability blocked by DB) |
| 3 | All database tables created successfully | ❌ FAIL |
| 4 | Discovery search works with real data | ❌ FAIL |
| 5 | AI query parser returns valid structured output | ✅ PASS |
| 6 | Ad recovery engine returns ranked results | ✅ PASS |
| 7 | Analytics events written correctly | ❌ FAIL (runtime) |
| 8 | Mobile screens connected and reachable | ❌ FAIL |
| 9 | Compliance layer prevents unsupported sources | ✅ PASS |
| 10 | No breaking changes introduced | ⚠️ WARNING |

---

## Working Features

- **Compliance layer** (`src/compliance/discovery-compliance.js`) — legal-only
  source allow-list, attribution enforcement, rate-limit caps, credential
  stripping. Fully unit-tested.
- **AI query parser** (`src/ai/ad-discovery-assistant.js`) — deterministic NLU
  producing structured filters with city→country resolution, gender/date/
  platform/category extraction.
- **Ad recovery engine** (`src/discovery/ad-recovery-engine.js`) — fuzzy
  (Levenshtein), keyword, category, location, gender, platform, and date scoring
  with deterministic ranking.
- **Normalization** (`src/discovery/ad-index-service.js`) — adnazo/meta/google
  document normalization.
- **Route registration** — discovery router mounted at `/api`; `/discover` page
  served.
- **Web discover page** (`discover.html`) — functional UI with XSS escaping.
- **Unit tests** — 209/209 assertions pass.

---

## Broken Features

- **Database schema** — `ad_index`, `ad_search_logs`, `ad_recovery_events` do
  not exist at runtime; `ad_sources` retains the legacy schema.
- **Search** — `/api/discovery/search` returns HTTP 500 (`no such table`).
- **Recovery** — `/api/discovery/recover` returns HTTP 500.
- **Analytics persistence** — writes silently no-op against missing tables.
- **Mobile screens** — orphaned `.jsx` files with zero references.

---

## Missing Integrations

1. **Migration runner** — no `apply-*.js` script or startup hook runs
   `migrations/create_ad_discovery.sql`.
2. **Data materialization** — `AdIndexService.syncFromMarketplace()` is never
   invoked, so `ad_index` would be empty even with a valid schema.
3. **Mobile navigation** — `DiscoverAdsScreen`, `AdRecoveryScreen`, and
   `SearchResultScreen` are not imported or routed anywhere.
4. **`ad_sources` schema reconciliation** — the discovery migration conflicts
   with the legacy `ad_sources` table.

---

## Root Cause Summary

The Phase 17.1 implementation delivered complete, well-tested **pure logic** but
skipped the **runtime wiring**:

- The migration is lazy and fragile (`ensureSchema()` swallows errors and runs
  the whole file in one transaction that aborts on the `ad_sources` collision).
- No startup hook materializes marketplace data into the index.
- Mobile components were authored but never connected to a router or entry point.

---

## Recommended Next Phase

**Phase 17.2 — Runtime Integration Remediation**

1. Add a dedicated `apply-discovery-schema.js` (or startup migration runner) that
   runs the discovery migration after `db.js` opens the database.
2. Resolve the `ad_sources` collision (rename the discovery table to
   `discovery_ad_sources`, or add an `ALTER TABLE` evolution of the legacy table).
3. Split the migration into individually-committed statements so a partial
   failure does not roll back unrelated tables.
4. Invoke `index.syncFromMarketplace()` on server boot to populate `ad_index`.
5. Wire the three mobile screens into the mobile navigation/router.
6. Add rate limiting to public discovery endpoints.
7. Re-run the verification audit to confirm end-to-end search/recovery/analytics.

---

## Generated Reports

- `DISCOVERY_MVP_VERIFICATION_REPORT.md`
- `DISCOVERY_API_VALIDATION.md`
- `DISCOVERY_DATABASE_VALIDATION.md`
- `DISCOVERY_SECURITY_REVIEW.md`
- `DISCOVERY_PERFORMANCE_REPORT.md`
- `PHASE_17_1_VERIFICATION_AUDIT.md` (this file)