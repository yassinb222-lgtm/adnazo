# Discovery MVP Architecture
## Adnazo — Phase 17.1

**Status:** Implemented (MVP)
**Scope:** Legal data sources only. No scraping. No global-scale indexing.

---

## 1. Overview

The Discovery MVP adds a **unified ad index** and a **recovery engine** on top of the
existing Adnazo marketplace without replacing or breaking any marketplace functionality.

It serves one primary job: help a user **rediscover** an advertisement they saw
previously on Facebook/Instagram/TikTok/Google, or on Adnazo itself, using structured
filters and/or a natural-language query.

### Examples

Structured recovery:
```
POST /api/discovery/recover
{ "city": "Nador", "category": "Fashion", "gender": "men", "keyword": "black jacket", "platform": "meta", "date_range": "last_7_days" }
```

Natural-language recovery:
```
POST /api/discovery/recover
{ "query": "I saw a men's black jacket ad in Nador on Facebook last week" }
→ parsed → { country:"Morocco", city:"Nador", category:"Fashion", gender:"Men", keyword:"black jacket", platform:"meta", date_range:"last_7_days" }
```

---

## 2. Components

| Component | File | Responsibility |
|-----------|------|----------------|
| Discovery schema | `migrations/create_ad_discovery.sql` | `ad_index`, `ad_sources`, `ad_search_logs`, `ad_recovery_events` + indexes |
| Compliance | `src/compliance/discovery-compliance.js` | Legal-source allow-list, attribution, platform restrictions, API limits |
| Ad index service | `src/discovery/ad-index-service.js` | Normalizes ads from Adnazo/stores/Meta/Google into a unified document and upserts into `ad_index` |
| SQLite adapter | `src/discovery/sqlite-adapter.js` | Adapts the real better-sqlite3 handle to a `{ run, get, all }` interface |
| Recovery engine | `src/discovery/ad-recovery-engine.js` | Pure scoring: fuzzy + keyword + category + location + gender + platform + date |
| AI query parser | `src/ai/ad-discovery-assistant.js` | Natural-language → structured filters (deterministic, no LLM) |
| Analytics | `src/discovery/discovery-analytics.js` | Tracks searches, recoveries, failures, platform/city/category usage |
| Routes | `src/modules/discovery/discovery-routes.js` | `GET /api/discovery/search`, `/ad/:id`, `/trending`, `/categories`, `/platforms`, `/sources`, `/analytics`; `POST /api/discovery/recover` |
| Web UI | `discover.html` (route `/discover`) | Faceted search + natural-language recovery |
| Mobile | `src/components/DiscoverAdsScreen.jsx`, `AdRecoveryScreen.jsx`, `SearchResultScreen.jsx` | Discovery, recovery, and shared result screens |

---

## 3. Unified Ad Document

Every source normalizes into the same shape stored in `ad_index`:

```
id, external_id, source_platform, advertiser_name, ad_title, ad_description,
category, subcategory, country, city, gender, media_url, destination_url,
publication_date, status, source_url, attribution, license
```

Dedupe key: `UNIQUE(source_platform, external_id)`, with `ON CONFLICT ... DO UPDATE`.

### Source mapping

| Source | `source_platform` | Normalizer |
|--------|-------------------|-----------|
| Adnazo marketplace (`ads`) | `adnazo` | `normalizeAdnazoAd` |
| Adnazo stores (`stores`) | `adnazo_store` | `normalizeAdnazoStore` |
| Meta Ad Library | `meta` | `normalizeMetaAd` |
| Google Ads Transparency | `google` | `normalizeGoogleAd` |

---

## 4. Search & Recovery Path

### Search (`GET /discovery/search`)
- Applies server-side `LIKE` keyword filter plus exact facet filters (country, city, category, gender, platform, status).
- Index-backed via `ad_index` composite indexes (no full-table JS ranking at scale).

### Recovery (`POST /discovery/recover`)
1. If a natural-language `query` is provided alone, `parseDiscoveryQuery` converts it to structured filters.
2. A broad candidate window is fetched from `ad_index` using exact facet filters.
3. `recover()` ranks candidates via fuzzy + keyword + category + location + gender + platform + date scoring.
4. The response returns `{ parsed, results: [{ ad, score, reasons }], total }`.
5. The event is recorded in `ad_recovery_events` for relevance tracking.

---

## 5. Compliance Guardrails

- **Allow-list only.** `meta`, `google`, `adnazo`, `adnazo_store`. Anything else is rejected — a hard "no scraping" guardrail.
- **Attribution required.** Social/search sources must carry advertiser, source URL, or attribution.
- **API limits.** `meta` capped at 60/min; `google` at 30/min (metadata; enforced by connector later).
- **Credential stripping.** `api_key`, `access_token`, `scraped_from` are removed on normalization.

---

## 6. Analytics

`ad_search_logs` and `ad_recovery_events` record:
- `searches`
- `successful_recoveries` (outcome = confirmed)
- `failed_searches` (results_count = 0)
- `platform_usage` / `city_usage` / `category_usage`

Exposed via `GET /api/discovery/analytics`.

---

## 7. Constraints & Known Limits

- **SQLite** remains the runtime DB (single-writer). This MVP is bounded to MVP scale,
  not global indexing. The Phase 17.0 audit covers the long-term search/storage migration path.
- **No real platform connectors yet.** Meta/Google records are ingested through the
  documented `AdIndexService.upsert()` contract; actual API clients are out of MVP scope.
- **Deterministic AI parser.** The NLU is rule-based (no LLM call); it can be swapped for
  LLM function-calling later without changing the route contract.
- **No scraping.** Ingestion must come from legal ad-library APIs / licensed data.

---

*Part of the Phase 17.1 Discovery MVP. No existing marketplace functionality is modified.*