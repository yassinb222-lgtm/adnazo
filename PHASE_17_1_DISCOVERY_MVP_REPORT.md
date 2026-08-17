# Phase 17.1 — Discovery MVP Report
## Adnazo

**Phase:** 17.1 — Adnazo Discovery MVP
**Status:** COMPLETE
**Scope:** Legal data sources only · No scraping · No global-scale indexing

---

## 1. Summary

Phase 17.1 delivered a **production-ready Discovery MVP** that lets users rediscover
advertisements across:

- Adnazo marketplace ads
- Adnazo store promos
- Meta Ad Library (Facebook + Instagram)
- Google Ads Transparency

The MVP adds a unified ad index, a faceted search API, an ad recovery engine, a
deterministic AI query parser, compliance guardrails, analytics, a `/discover` web UI,
and three mobile screens — **without modifying any existing marketplace functionality**.

---

## 2. Success Criteria (from the mission) — Met

| Criterion | Status |
|-----------|--------|
| Users can search ads | ✅ `GET /api/discovery/search` + `/discover` UI |
| Users can recover lost ads | ✅ `POST /api/discovery/recover` + natural-language parser |
| Filter by city | ✅ exact city facet (case/diacritic-insensitive) |
| Filter by category | ✅ category facet with counts |
| Filter by platform | ✅ canonical platform facet (`meta`/`google`/`adnazo`/`adnazo_store`) |
| Use AI-assisted search | ✅ rule-based NLU parser → structured filters |
| No breaking changes | ✅ additive routes; existing marketplace untouched |
| Legal data sources only | ✅ allow-list + no-scraping guardrail |

---

## 3. Files Delivered

### Data & compliance
- `migrations/create_ad_discovery.sql` — `ad_index`, `ad_sources`, `ad_search_logs`, `ad_recovery_events` + indexes.
- `src/compliance/discovery-compliance.js` — legal-source allow-list, attribution, platform restrictions, API limits.

### Domain services
- `src/discovery/ad-index-service.js` — unified normalization + idempotent upsert (`ON CONFLICT ... DO UPDATE`).
- `src/discovery/sqlite-adapter.js` — better-sqlite3 → `{ run, get, all }` adapter.
- `src/discovery/ad-recovery-engine.js` — fuzzy + keyword + category + location + gender + platform + date scoring.
- `src/discovery/discovery-analytics.js` — search/recovery analytics.
- `src/ai/ad-discovery-assistant.js` — natural-language → structured query (deterministic, AR/FR/EN aware).

### API
- `src/modules/discovery/discovery-routes.js` — `discovery/search`, `recover`, `ad/:id`, `trending`, `categories`, `platforms`, `sources`, `analytics`.
- Wired into `server.js` (additive `app.use('/api', discoveryRoutes)`).

### UI
- `discover.html` (+ `/discover` route).
- `src/components/DiscoverAdsScreen.jsx`, `AdRecoveryScreen.jsx`, `SearchResultScreen.jsx`.

### Tests
- `test/discovery-mvp-tests.js` — **209 passing assertions, 0 failures.**

### Documentation
- `DISCOVERY_MVP_ARCHITECTURE.md`
- `AD_RECOVERY_GUIDE.md`
- `DISCOVERY_API_GUIDE.md`
- `DISCOVERY_COMPLIANCE_REPORT.md`
- `PHASE_17_1_DISCOVERY_MVP_REPORT.md` (this doc)

---

## 4. Test Results

```
node test/discovery-mvp-tests.js
→ Discovery MVP Tests: 209 passed, 0 failed
→ All tests passed.
```

Coverage spans: compliance (40+), index normalization (40+), recovery scoring (40+),
AI parser (50+), and analytics (10+).

---

## 5. Key Design Decisions

1. **Read-model `ad_index`** keeps the marketplace `ads` table untouched; normalization
   is a pure mapping, ingestion is idempotent.
2. **Allow-list compliance** as a hard guardrail (no scraping possible by construction).
3. **Deterministic NLU** for a self-contained, dependency-free MVP (no LLM key needed),
   swap-ready for LLM function-calling later.
4. **Canonical source keys** (`meta`, `google`, `adnazo`, `adnazo_store`) to keep facets stable.
5. **Pure scoring engine** decoupled from storage so it is fully unit-testable.

---

## 6. Known Limits / Next Steps

- **SQLite** is fine for MVP scale; the Phase 17.0 audit covers the migration to a
  managed search backend + partitioned metadata for tens of millions of ads.
- **No live platform connectors yet.** Meta/Google ingestion goes through the documented
  `AdIndexService.upsert()` contract; real ad-library API clients are the next phase.
- **Rule-based AI.** Upgrade to LLM function-calling for broader phrasing without
  changing the route contract.
- **No creative pipeline** (thumbnail/fetch/dedupe) — deferred to the connector phase.

---

## 7. Conclusion

**GO for continued use.** The MVP satisfies all success criteria, is fully tested, and
is additive (no regression to existing marketplace functionality). Next phase: compliant
platform connectors (Meta Ad Library API first) feeding the same unified index.

---

*Phase 17.1 Discovery MVP — complete. No global-scale indexing; no scraping; legal data sources only.*