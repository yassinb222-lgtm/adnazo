# Phase 17.2 Execution Plan

> Continues from Phase 17.1A state. This plan is **audit + context reduction only** —
> no code modification is performed in this phase. It defines the ordered work items
> for the subsequent implementation phase (Phase 17.2 implementation), grounded in the
> compact context in `PHASE_17_2_COMPACT_CONTEXT.md`.

---

## 1. Objective

Complete the Ad Discovery **connector ingestion + mobile integration** track, building
on the Phase 17.1 read-model (`ad_index`) and the Phase 17.1A runtime hardening. The
two remaining deliverables are:

1. **External connector ingestion** (Meta Ad Library + Google Ads Transparency) wired
   end-to-end through the queue → connector → `ad_index` → analytics path.
2. **Mobile discovery experience** — a React Native discovery screen + API client that
   consumes the existing `/api/discovery/*` endpoints.

---

## 2. Current State (verified from source)

| Layer | Status |
|-------|--------|
| `ad_index` read-model + normalization | ✅ Phase 17.1 complete |
| Recovery engine (pure ranking) | ✅ Phase 17.1 complete |
| Discovery analytics | ✅ Phase 17.1 complete |
| Rate limiting + schema bootstrap | ✅ Phase 17.1A complete |
| Compliance (allow-list, attribution) | ✅ Phase 17.1 + 17.2 complete |
| Connector classes (Meta/Google) | ✅ Phase 17.2 complete (not configured until creds) |
| ConnectorManager + tracking tables | ✅ Phase 17.2 complete |
| Freshness + import queue + connector analytics | ✅ Phase 17.2 complete |
| Connector admin routes | ✅ Phase 17.2 complete |
| **Mobile discovery screen / API client** | ❌ **MISSING** |
| **Queue worker processing (BullMQ consumer)** | ❌ **MISSING** |

---

## 3. Work Items (ordered)

### W1 — Queue worker consumer (backend)
- **Problem:** `import-queue.js` only *enqueues* jobs; nothing *consumes* them. Jobs
  (`meta_sync`, `google_sync`, `reindex`, `cleanup`) are never executed in production.
- **Action (next phase):** Add a BullMQ `Worker` (or a cron-driven poller using the
  in-memory fallback) that:
  - `meta_sync` / `google_sync` → `ConnectorManager.syncSource(sourceKey)`.
  - `reindex` → `AdIndexService.syncFromMarketplace()`.
  - `cleanup` → `freshness.applyFreshness()` + prune old `discovery_sync_runs`.
- **Verify:** enqueue → job executes → `discovery_sync_runs` row transitions to
  `success`/`failed`; `ad_index` gains rows for configured sources.

### W2 — Connector configuration + smoke test
- **Problem:** Meta/Google connectors return `[]` (not configured) without env creds
  and an injectable `httpClient`. No real HTTP client is wired.
- **Action:** Provide an official HTTP client adapter (e.g., `axios`/`fetch`) injected
  into the connectors; document `META_ADS_ARCHIVE_TOKEN` and
  `GOOGLE_ADS_TRANSPARENCY_KEY`; add a `not_configured` health path test.
- **Verify:** `GET /api/discovery/connectors/health` reports `not_configured` without
  creds and `healthy` after a successful sync (with a mocked official client).

### W3 — Mobile discovery API client
- **Problem:** `mobile-app/src/api/` has no discovery client.
- **Action:** Add `mobile-app/src/api/discovery.ts` exposing typed functions:
  `searchDiscovery(params)`, `recoverAd(query)`, `getTrending(limit)`,
  `getCategories()`, `getPlatforms()` — hitting `/api/discovery/*` via the existing
  `client.ts` base.
- **Verify:** Type-checks against `mobile-app/src/types/index.ts`; unit test with mocked
  fetch.

### W4 — Mobile discovery screen
- **Problem:** No discovery screen in `mobile-app/src/screens/`.
- **Action:** Add `mobile-app/src/screens/DiscoveryScreen.tsx` (search bar + trending +
  results list + recovery entry) using existing `components/` (AdCard, SearchBar,
  EmptyState, LoadingSpinner, CategoryFilter). Register in `TabNavigator`/`MainStack`.
- **Verify:** Screen renders; navigation entry added; results render from W3 client.

### W5 — Mobile store slice (optional, if state needed)
- **Action:** Add `mobile-app/src/store/discoverySlice.ts` (status, results, trending,
  error) if the screen needs shared state; otherwise keep local component state.
- **Verify:** Redux store compiles and integrates via `store/index.ts`.

### W6 — End-to-end validation
- **Action:** Run existing tests (`test/discovery-mvp-tests.js`,
  `test/discovery-connectors-tests.js`, `test/discovery-runtime-tests.js`) plus new
  mobile tests; confirm no regression in `server.js` route mounting.
- **Verify:** All discovery tests green; mobile `tsc`/jest pass.

---

## 4. Risk Register

| Risk | Mitigation |
|------|-----------|
| Connectors remain unconfigured in prod (no creds) | Document env vars; ship `not_configured` health as first-class state |
| BullMQ requires Redis | Keep in-memory fallback; add worker that also works without Redis |
| `freshness-service`/`connector-analytics` bind module-level adapter (hard to unit test) | Refactor to accept injected adapter (deferred, low priority) |
| `buildManager()` creates new manager per request | Acceptable for admin endpoints; consider singleton if perf matters |
| Mobile build tooling (React Native) may have prior build failures | Follow `mobile-app/package.json` scripts; run `tsc --noEmit` before `jest` |

---

## 5. Definition of Done

- Queue consumer executes all four job types and records sync runs.
- Connectors report accurate health (`not_configured` / `healthy` / `error`).
- Mobile app has a working discovery screen backed by typed API client.
- All existing + new discovery tests pass; no route-mount regressions.
- No scraping / browser automation introduced anywhere; attribution preserved.

---

## 6. Out of Scope (this phase)

- Enabling tiktok/linkedin/pinterest/x connectors (registered but disabled).
- Any code modification (this phase is audit + context reduction only).
- Loading archived audit reports into context.