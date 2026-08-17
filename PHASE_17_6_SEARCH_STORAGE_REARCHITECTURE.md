# Phase 17.6 — Search & Storage Re-Architecture

**Date:** 2026-08-16
**Goal:** Prepare Adnazo for millions of ads and large-scale discovery.
**Constraint:** Do not break existing marketplace functionality.
**Status:** Architecture + implementation plan (no code changes in this phase).

---

## 1. Search Engine Evaluation

| Criterion | Meilisearch | Typesense | Elasticsearch |
|-----------|-------------|-----------|---------------|
| Deployment complexity | Very low (single binary) | Low (single binary) | High (JVM cluster) |
| Operational overhead | Minimal | Minimal | Significant (tuning, shards) |
| Typo tolerance | ✅ Built-in | ✅ Built-in | ⚠️ Fuzzy query (manual) |
| Faceted filtering | ✅ Native `filter` | ✅ Native `filter_by` | ✅ Aggregations |
| Arabic support | ⚠️ No native Arabic tokenizer (needs custom) | ⚠️ No native Arabic tokenizer | ✅ ICU/analysis-arabic plugin |
| Multi-language (ar/fr/en) | Partial (needs per-field settings) | Partial | ✅ Full (ICU + analyzers) |
| Ranking customization | ⚠️ Limited (fixed rules) | ✅ Custom ranking fields | ✅ Full (function_score) |
| Vector/semantic search | ⚠️ Experimental | ⚠️ Built-in (embedding) | ✅ Full (dense_vector + kNN) |
| Scale (50M docs) | ✅ (with RAM/disk) | ✅ | ✅ (proven) |
| Self-hosted cost | Lowest | Low | Highest |
| Managed offering | Meilisearch Cloud | Typesense Cloud | Elastic Cloud |

### Recommendation: **Meilisearch (primary) + Typesense as fallback**

**Rationale:**

1. **Lowest operational burden** — single Rust binary, no JVM, no shard management. Matches the team's current single-server SQLite/Node footprint.
2. **Native typo tolerance + faceted filtering** — exactly the two features the discovery engine needs (recovery of "mis-remembered" ads + country/city/category/gender/platform/date facets).
3. **Custom ranking rules** — Meilisearch's `rankingRules` (words, typo, proximity, attribute, sort, exactness) plus `customRanking` (sortable attributes) can encode the required **relevance + recency + recovery-score** ordering.
4. **Cost** — self-hosted Meilisearch is the cheapest option that still meets 50M-doc scale with adequate RAM.

**Why not Elasticsearch:** overkill for the current team size and budget; the Arabic ICU plugin and vector search are the only advantages, and both can be deferred (Arabic handled via a custom normalization pipeline; vectors deferred to Phase 17.7 NLU).

**Why not Typesense as primary:** comparable to Meilisearch but with a slightly higher ops surface and less mature typo/ranking ergonomics; retained as a drop-in fallback because its API shape is nearly identical.

**Escape hatch:** if the team later needs true semantic/vector search, add a dedicated vector store (Qdrant or pgvector) alongside Meilisearch rather than migrating to Elasticsearch.

---

## 2. Full-Text Search (Arabic / French / English)

### 2.1 Strategy: normalize-then-index (language-agnostic)

Meilisearch does not ship a native Arabic tokenizer. The solution is to **pre-normalize text at ingestion** using the existing `normalizeSearchText()` logic in `src/discovery-utils.js`, which already handles Arabic:

```
NFD decomposition → strip diacritics → أإآ→ا → ى→ي → ة→ه
```

**Implementation:**

- Add a `search_text` field (or a set of normalized fields) to the Meilisearch document at index time, produced by `normalizeSearchText()`.
- Store the **original** text in display fields (`ad_title`, `ad_description`, `advertiser_name`) and the **normalized** text in search fields (`ad_title_norm`, `ad_description_norm`, `advertiser_name_norm`).
- Configure Meilisearch `searchableAttributes` to rank normalized fields, and `displayedAttributes` to return originals.
- French/English require no special tokenizer — Meilisearch's default handles Latin scripts natively; Arabic is handled by the normalization pipeline (no diacritics, unified hamza/ta-marbuta/ya forms).

### 2.2 Index schema (Meilisearch document)

```json
{
  "id": "meta:12345",
  "external_id": "12345",
  "source_platform": "meta",
  "advertiser_name": "Original Advertiser",
  "advertiser_name_norm": "normalized advertiser",
  "ad_title": "Original title",
  "ad_title_norm": "normalized title",
  "ad_description": "Original description",
  "ad_description_norm": "normalized description",
  "category": "Fashion",
  "subcategory": "Jackets",
  "country": "MA",
  "city": "Nador",
  "gender": "men",
  "platform": "meta",
  "publication_date": "2026-08-01",
  "publication_timestamp": 1780000000,
  "status": "active",
  "media_url": "https://...",
  "destination_url": "https://...",
  "source_url": "https://...",
  "attribution": "Meta Ad Library",
  "license": "platform_terms",
  "recovery_score": 0
}
```

---

## 3. Faceted Search

All six required facets map directly to existing `ad_index` columns (already indexed in SQLite) and become Meilisearch `filterableAttributes`:

| Facet | Field | Type |
|-------|-------|------|
| Country | `country` | string (filter) |
| City | `city` | string (filter) |
| Category | `category` | string (filter) |
| Gender | `gender` | string (filter) |
| Platform | `platform` | string (filter) |
| Date range | `publication_timestamp` | integer (filter: `>=`/`<=`) |

**Note:** `publication_date` is currently a TEXT column in SQLite. For Meilisearch, store a companion `publication_timestamp` (Unix epoch) to enable efficient numeric range filtering. The existing `idx_ad_index_pub_date` SQLite index remains for backward compatibility.

---

## 4. Ranking

### 4.1 Meilisearch `rankingRules` (ordered)

```
words, typo, proximity, attribute, sort, exactness, custom_ranking
```

### 4.2 `customRanking` attributes (ordered)

```
recovery_score:desc, publication_timestamp:desc
```

This encodes the three required signals:

| Signal | Mechanism |
|--------|-----------|
| **Relevance** | words/typo/proximity/attribute/exactness (built-in) |
| **Recency** | `publication_timestamp:desc` |
| **Recovery score** | `recovery_score:desc` (positive/negative feedback from `ad_recovery_events`) |

### 4.3 Recovery score lifecycle

- `recovery_score` starts at 0.
- Each confirmed "this is it" (`outcome = 'confirmed'` in `ad_recovery_events`) increments it; each "not it" decrements it.
- A background job (BullMQ) periodically re-syncs `recovery_score` from `ad_recovery_events` into Meilisearch via partial document updates.
- This closes the loop identified in Phase 17.0 (no feedback-driven ranking).

---

## 5. Migration Strategy (no marketplace breakage)

### 5.1 Principle: **SQLite remains the system of record; Meilisearch is a derived read-model.**

The existing marketplace (ads, stores, orders, payments, etc.) is **untouched**. Meilisearch is introduced purely as a search projection of `ad_index`, exactly mirroring how `ad_index` is already a read-model over `ads`/`stores`.

### 5.2 Dual-write / backfill

1. **Keep `ad_index` in SQLite** as the canonical, idempotent store (source of truth for compliance, upsert dedupe, and audit).
2. **Add a sync service** (`src/discovery/search-sync.js`) that:
   - On every `AdIndexService.upsert()`, enqueues a BullMQ job to upsert the same doc into Meilisearch (async, non-blocking).
   - On startup, runs a full backfill from `ad_index` → Meilisearch.
3. **Search reads go to Meilisearch** (`GET /api/discovery/search` switches its data source behind the same route contract), with **SQLite fallback** if Meilisearch is down (graceful degradation).

### 5.3 Rollout phases (zero-downtime)

| Phase | Action | Marketplace impact |
|-------|--------|--------------------|
| 0 | Deploy Meilisearch (docker-compose) | None |
| 1 | Backfill `ad_index` → Meilisearch | None (read-only) |
| 2 | Dual-write on upsert | None |
| 3 | Shadow-read (compare SQLite vs Meilisearch results) | None |
| 4 | Cut over `/api/discovery/search` to Meilisearch | None (same route) |
| 5 | Remove in-memory ranking path | None |

The marketplace's own search (`/api/search`, `/api/ai-search`, etc.) is **not** migrated in this phase — only the discovery surface. This isolates risk.

---

## 6. Performance Targets

| Metric | 1M ads | 10M ads | 50M ads |
|--------|--------|---------|---------|
| Search latency (p50) | < 30ms | < 50ms | < 80ms |
| Search latency (p95) | < 80ms | < 150ms | < 250ms |
| Facet+filter query | < 50ms | < 100ms | < 150ms |
| Indexing throughput | 1k docs/s | 5k docs/s | 10k docs/s |
| Meilisearch RAM | ~2 GB | ~8 GB | ~32 GB |
| Meilisearch disk | ~5 GB | ~50 GB | ~250 GB |

> Meilisearch is memory-mapped; RAM scales roughly linearly with corpus size. 50M ads is feasible on a single 32–64 GB node; beyond that, consider Meilisearch Cloud or sharding.

---

## 7. Estimated Infrastructure Cost

### 7.1 Self-hosted (recommended for 1M–10M)

| Component | Spec | Monthly (VPS) |
|-----------|------|---------------|
| Meilisearch node (1M) | 4 vCPU / 8 GB | ~$40 |
| Meilisearch node (10M) | 8 vCPU / 32 GB | ~$160 |
| Meilisearch node (50M) | 16 vCPU / 64 GB | ~$400 |
| Existing app + SQLite | unchanged | unchanged |

### 7.2 Managed (optional)

| Provider | 1M | 10M | 50M |
|----------|-----|-----|-----|
| Meilisearch Cloud | ~$100/mo | ~$400/mo | ~$1,500/mo |
| Typesense Cloud | ~$150/mo | ~$600/mo | ~$2,000/mo |
| Elastic Cloud | ~$250/mo | ~$1,000/mo | ~$3,500/mo |

**Recommended:** self-hosted Meilisearch on the existing VPS for 1M–10M; evaluate managed at 50M.

---

## 8. Migration Roadmap

| Milestone | Deliverable | Est. effort |
|-----------|-------------|-------------|
| M1 | Deploy Meilisearch via docker-compose; health check | 0.5 day |
| M2 | `search-sync.js` backfill + dual-write (BullMQ) | 2–3 days |
| M3 | Normalization pipeline (reuse `normalizeSearchText`) + index settings | 1–2 days |
| M4 | Facet + ranking config (customRanking: recovery_score, timestamp) | 1 day |
| M5 | Shadow-read + parity tests (SQLite vs Meilisearch) | 2 days |
| M6 | Cut over `/api/discovery/search` with SQLite fallback | 1 day |
| M7 | Recovery-score feedback loop (from `ad_recovery_events`) | 2 days |
| M8 | Load test at 1M/10M/50M synthetic corpus | 2 days |
| M9 | Monitoring + alerting (index lag, query latency) | 1 day |

**Total: ~2–3 weeks** for a single engineer.

---

## 9. Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Meilisearch outage | SQLite fallback path in `/api/discovery/search` |
| Index drift (SQLite vs Meilisearch) | Dual-write + periodic reconciliation job |
| Arabic tokenization gaps | Normalize-then-index pipeline (already proven in `discovery-utils.js`) |
| RAM cost at 50M | Evaluate managed offering or sharding |
| Marketplace regression | Discovery-only migration; marketplace search untouched |

---

## 10. Conclusion

- **Recommended engine:** Meilisearch (self-hosted), Typesense as fallback.
- **Approach:** SQLite stays the system of record; Meilisearch is a derived search read-model over `ad_index`.
- **Full-text:** normalize-then-index reusing existing Arabic normalization; French/English native.
- **Facets:** all six map to existing `ad_index` columns.
- **Ranking:** relevance (built-in) + recency (`publication_timestamp`) + recovery score (`recovery_score`).
- **Cost:** ~$40–$400/mo self-hosted depending on scale.
- **Roadmap:** ~2–3 weeks, zero marketplace downtime.

*This document is an architecture + implementation plan. It introduces no code, database, or route changes in this phase.*