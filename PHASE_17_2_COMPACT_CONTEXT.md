# Phase 17.2 Compact Working Context

> Fresh execution context. Prior audit reports intentionally NOT loaded.
> Scope limited to: `server.js`, `db.js`, `src/modules/discovery/*`, `src/discovery/*`, `mobile-app/*`.
> Continue from **Phase 17.1A** state only.

---

## 1. Prior Findings Summary (< 1000 words)

**Phase 17.0 (Architecture Audit)** established the Ad Discovery vision: a unified
`ad_index` read-model normalizing ads from legal sources (Adnazo marketplace, Adnazo
stores, Meta Ad Library, Google Ads Transparency). Hard rule: **NO scraping / NO browser
automation** — only official APIs and public transparency sources. Compliance modules
enforce a source allow-list and mandatory attribution.

**Phase 17.1 (Discovery MVP)** delivered the core read path:
- `src/discovery/ad-index-service.js` — `AdIndexService` with idempotent upsert
  (`UNIQUE(source_platform, external_id)`), `search`, `getById`, `trending`,
  `categories`, `platforms`, and `syncFromMarketplace()` (materializes `ads` + `stores`).
- `src/discovery/ad-recovery-engine.js` — pure scoring (fuzzy Levenshtein, keyword,
  category, location, gender, platform, date-range) with no DB access.
- `src/discovery/discovery-analytics.js` — `DiscoveryAnalytics` writing to
  `ad_search_logs` and `ad_recovery_events`.
- `src/discovery/sqlite-adapter.js` — `createSqliteAdapter(db)` → `{run,get,all,exec}`.
- `src/compliance/discovery-compliance.js` — legal source registry + validation.
- `src/modules/discovery/discovery-routes.js` — mounted at `/api`; endpoints
  `search`, `recover`, `ad/:id`, `trending`, `categories`, `platforms`, `sources`,
  `analytics`. `ensureSchema()` bootstraps `ad_index` from `create_ad_discovery.sql`.

**Phase 17.1A (Runtime Remediation)** added:
- Rate limiting on public discovery endpoints (`search` 60/min, `trending` 30/min)
  via `src/middleware/security.js` `rateLimit()`.
- Idempotent schema bootstrap (`ensureSchema`) so the API self-heals on cold start.
- Defensive normalization (Arabic diacritic folding, gender ordering fix).

**Phase 17.2 (Connectors — current)** introduced the external-source ingestion layer:
- `src/compliance/source-compliance.js` — connector allow-list (meta, google enabled;
  tiktok/linkedin/pinterest/x registered but disabled). `validateImport`,
  `sanitizeImport`, `validateApiLimits`, `getComplianceReport`.
- `src/connectors/connector-manager.js` — `BaseConnector` (lifecycle: connect/fetchAds/
  normalize/validate/healthCheck/sync) + `ConnectorManager`. Persists to
  `discovery_import_logs`, `discovery_sync_runs`, `discovery_source_health`.
- `src/connectors/meta-ad-library.js` — official `ads_archive` API; requires
  `META_ADS_ARCHIVE_TOKEN`; returns `[]` when unconfigured (never scrapes).
- `src/connectors/google-transparency.js` — official/public source; requires
  `GOOGLE_ADS_TRANSPARENCY_KEY` + injectable httpClient; returns `[]` when unconfigured.
- `src/discovery/freshness-service.js` — `classifyFreshness` (new/active/stale/expired;
  30/90 day thresholds), `applyFreshness`, `getFreshnessSummary`.
- `src/discovery/import-queue.js` — BullMQ queue (`meta_sync`, `google_sync`,
  `reindex`, `cleanup`) with in-memory fallback when Redis absent.
- `src/discovery/connector-analytics.js` — import counts, sync stats, source health.
- `src/modules/discovery/connector-routes.js` — mounted at `/api/discovery/connectors`;
  endpoints `/`, `/dashboard`, `/health`, `/freshness`, `/sync/:sourceKey`,
  `/enqueue/:sourceKey`, `/queue`.

**Mobile (Phase 17.2 target):** `mobile-app/` is a React Native app (App.tsx, index.js,
app.json, tsconfig.json). `mobile-app/src/` contains `api/`, `components/`, `config/`,
`hooks/`, `localization/`, `navigation/`, `screens/`, `services/`, `store/`, `theme/`,
`types/`, `utils/`. **No discovery screen or API client exists yet** — the web-only
`src/components/DiscoverAdsScreen.jsx` / `AdRecoveryScreen.jsx` / `SearchResultScreen.jsx`
are React (web) components, not mobile. Mobile discovery integration is the open gap.

**Known open items / risks:**
- Connectors are "not configured" until official API credentials are supplied via env.
- `import-queue.js` requires Redis for real BullMQ; falls back to in-memory.
- `connector-routes.js` `buildManager()` constructs a fresh manager per request (no
  shared instance) — acceptable for admin endpoints but worth noting.
- `freshness-service.js` and `connector-analytics.js` bind a module-level adapter at
  import time (require `db`), which complicates unit testing without a live DB.

---

## 2. Current File Map (allowed scope)

### Backend entry
- `db.js` — better-sqlite3 handle; exports `pool` (query with `$n`→`?` + `ILIKE`→`LIKE`
  conversion), `db` (raw), `dbPath`. WAL + foreign_keys ON.
- `server.js` — mounts `discoveryRoutes` at `/api` (line 276) and `connectorRoutes` at
  `/api/discovery/connectors` (line 277). Serves `discover.html`, `discover-mobile.html`,
  `discovery-sources-dashboard.html`.

### Discovery routes
- `src/modules/discovery/discovery-routes.js` — Phase 17.1 MVP read endpoints.
- `src/modules/discovery/connector-routes.js` — Phase 17.2 admin connector endpoints.

### Discovery services
- `src/discovery/sqlite-adapter.js` — adapter factory.
- `src/discovery/ad-index-service.js` — index + normalization + upsert + search.
- `src/discovery/ad-recovery-engine.js` — pure ranking.
- `src/discovery/discovery-analytics.js` — search/recovery analytics.
- `src/discovery/freshness-service.js` — freshness lifecycle.
- `src/discovery/import-queue.js` — BullMQ queue.
- `src/discovery/connector-analytics.js` — connector metrics.

### Mobile app
- `mobile-app/App.tsx`, `mobile-app/index.js`, `mobile-app/app.json`,
  `mobile-app/tsconfig.json`, `mobile-app/package.json`.
- `mobile-app/src/api/*` (ads, auth, chat, client, mobile, recommendations, search).
- `mobile-app/src/screens/*` (no discovery screen yet).
- `mobile-app/src/navigation/*` (AppNavigator, AuthStack, MainStack, TabNavigator).
- `mobile-app/src/store/*` (adsSlice, authSlice, etc.).

### Dependencies (read for context, outside allowed list)
- `src/compliance/discovery-compliance.js`, `src/compliance/source-compliance.js`.
- `src/connectors/connector-manager.js`, `meta-ad-library.js`, `google-transparency.js`.
- `src/ai/ad-discovery-assistant.js` (`parseDiscoveryQuery`).
- `src/middleware/security.js` (`rateLimit`).

---

## 3. Key Contracts

### ad_index columns (AD_INDEX_COLUMNS)
`external_id, source_platform, advertiser_name, ad_title, ad_description, category,
subcategory, country, city, gender, media_url, destination_url, publication_date,
status, source_url, attribution, license`

### Connector lifecycle (BaseConnector)
`connect()`, `fetchAds()`, `normalize(raw)`, `normalizeMany(rawAds)`, `validate(doc)`,
`healthCheck()`, `sync()`.

### Tracking tables (Phase 17.2)
- `discovery_import_logs` — per-doc import lifecycle (source_key, source_platform,
  external_id, source_url, advertiser_name, import_timestamp, last_sync_timestamp, status).
- `discovery_sync_runs` — per-sync run (source_key, started_at, finished_at, status,
  imported_count, updated_count, removed_count, error_message, duration_ms).
- `discovery_source_health` — per-source health (source_key, status, last_sync_at,
  last_error, consecutive_failures, updated_at).
- `discovery_sources` — source registry (source_key, display_name, is_active).

### Queue jobs
`meta_sync`, `google_sync`, `reindex`, `cleanup`.

---

## 4. Environment Variables (connectors)
- `META_ADS_ARCHIVE_TOKEN` — Meta Ad Library API token.
- `GOOGLE_ADS_TRANSPARENCY_KEY` — Google transparency key.
- `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` — BullMQ connection.

---

## 5. Constraints
- No code modification in this phase (audit + context reduction only).
- No scraping / browser automation anywhere.
- Attribution mandatory for social/search sources.
- Rate limits enforced per source (meta 60/min, google 30/min).