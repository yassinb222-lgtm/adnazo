# Adnazo Cross-Platform Advertising Discovery Engine
## AD_DISCOVERY_ARCHITECTURE

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** PROPOSED TARGET ARCHITECTURE — NOT IMPLEMENTED

> This document defines the recommended target architecture for the Ad Discovery Engine. No tables, routes, services, or connectors have been created as part of this audit.

---

## 1. Design Principles

1. **Additive, not invasive.** The engine must not regress the existing marketplace. It consumes/produces new read models and taps existing infrastructure (Redis, BullMQ, R2) without rewriting the monolith.
2. **Search-first.** Ad *discovery* is a search-and-rank problem. The storage of record and the serving layer are deliberately separated.
3. **Compliance-first ingestion.** Only index what is legally permitted (ad-library APIs, licensed data, or authorized submits). Never scrape social platforms.
4. **Normalize once, serve everywhere.** A canonical ad document is the contract between connectors, ranking, and mobile/web surfaces.
5. **Scale horizontally where it matters.** Search and creative storage must scale out; transactional metadata can stay modest.

---

## 2. Logical Architecture (Layer Diagram)

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PRESENTATION LAYER                               │
│  Web (Adnazo SPA)  ·  Mobile (Ad Discovery / Recovery / Unified Search) │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS / REST / GraphQL (BFF)
┌───────────────────────────────▼─────────────────────────────────────────┐
│                        API / BFF LAYER                                  │
│  ad-discovery-api  ·  ad-recovery-api  ·  unified-search-api            │
│  ai-discovery-intent (NLU → structured filter)                          │
└───────┬──────────────────────────┬──────────────────────────┬───────────┘
        │                          │                          │
┌───────▼──────────┐   ┌───────────▼────────────┐   ┌─────────▼──────────┐
│  SEARCH SERVING  │   │        AI LAYER        │   │   QUERY / CACHE    │
│  OpenSearch /    │   │  LLM intent parser     │   │   Redis (cache-    │
│  Elasticsearch   │   │  embedding model        │   │   aside, ranking   │
│  (inverted idx)  │   │  reranker               │   │   hot sets)        │
│  + Vector store  │   │  (text + image)         │   │                    │
│  (pgvector/      │   └──────────┬─────────────┘   └─────────┬──────────┘
│   Qdrant)        │              │                            │
└───────┬──────────┘              └──────────────┬─────────────┘
        │                                        │
┌───────▼────────────────────────────────────────▼───────────────────────┐
│                     INDEXING & NORMALIZATION PIPELINE                   │
│  Connectors → Normalizer → Dedupe (pHASH) → Enrich → Index (Bulk)       │
└───────┬─────────────────────────────────────────────────────────────────┘
        │  BullMQ jobs (imports / media / analytics / ad-index)
┌───────▼─────────────────────────────────────────────────────────────────┐
│                         DATA PLANE (storage of record)                  │
│  PostgreSQL (metadata, partitioned by ingested_month)                   │
│  Object Storage R2/S3 (creatives, thumbnails, manifests)                │
│  Vector Store (embeddings for text + image)                             │
└─────────────────────────────────────────────────────────────────────────┘
        │
┌───────▼─────────────────────────────────────────────────────────────────┐
│                     GOVERNANCE & COMPLIANCE PLANE                       │
│  Legal policy engine · retention scheduler · takedown/erasure · audit   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Breakdown

### 3.1 Presentation Layer (Mobile)

Three new mobile-first surfaces (detailed in `MOBILE_DISCOVERY_READINESS.md`):

- **Ad Discovery Screen** — browse/filter by Country, City, Category, Product Type, Gender, Brand, Date Range, Platform.
- **Ad Recovery Screen** — "I saw this ad" natural-language recall; returns ranked candidates with creative thumbnails and "This is it" confirmation.
- **Unified Search Screen** — one search box across ads, products, brands, advertisers, and imported cross-platform ads.

### 3.2 API / BFF Layer

| Endpoint (proposed) | Purpose |
|---------------------|---------|
| `POST /api/ad-discovery/search` | Structured filter search (geo + facets + date range) |
| `POST /api/ad-discovery/recover` | Natural-language recovery (intent → structured filters → ranked results) |
| `GET /api/ad-discovery/facets` | Aggregated facet counts for guided filtering |
| `POST /api/ad-recovery/confirm` | Mark a recovered ad as "found" for relevance feedback |
| `GET /api/unified-search?q=` | Combined search across marketplace + imported ad index |
| `GET /api/ad-sources` | Registry of compliant connectors and their sync status |

### 3.3 Query Intent / AI Layer

- **NLU intent parser** — converts "I saw a men's black jacket advertisement in Nador last week on Facebook" into:
  - `gender = men`
  - `category = Fashion → Jackets/Outerwear`
  - `color = black` (attribute facet)
  - `city = Nador`
  - `date_range = last 7 days`
  - `platform = Facebook`
  - `media_type = image/video`
- **Embedding model** — text embeddings for semantic matching ("men's black jacket" ≈ "men's puffer coat"), with optional multilingual (Arabic/French/English) support.
- **Image embedding / visual similarity** — optional CLIP-style model for "looks like the image I remember."
- **Reranker** — cross-encoder or learning-to-rank over the top-K candidates.

### 3.4 Search Serving Layer

- **Inverted index (managed OpenSearch/Elasticsearch or Meilisearch/Typesense)** for exact/partial/tokenized/fuzzy/faceted search.
- **Vector store** (pgvector or Qdrant) for similarity search and hybrid retrieval (BM25 + vector fusion).
- **Faceted search** over `platform`, `country`, `city`, `category`, `gender`, `brand`, `ad_type`, `date_range`.

### 3.5 Indexing & Normalization Pipeline

- **Connectors** (Section 3.6) pull from compliant sources.
- **Normalizer** maps heterogeneous ad-library fields to a canonical schema (Section 4).
- **Dedupe** uses deterministic (source + ad_id) plus perceptual hashing (pHash) to collapse duplicate creatives.
- **Enrichment** — brand resolution, category inference, gender detection, geo normalization, language detection.
- **Bulk indexing** via queue workers into search + vector + object storage.

### 3.6 Platform Connectors

| Connector | Access Path | Notes |
|-----------|-------------|-------|
| Meta Ad Library API | Public/API (subject to rate limits + data access) | Facebook + Instagram; good structured metadata |
| Google Ads Transparency Center | Requires verified advertiser identity; limited programmatic access | Careful: not a public API surface |
| TikTok Ad Library / Commercial Content Library | Limited access; geographic coverage | Metadata availability varies by region |

> Compliance gating is mandatory (see `COMPLIANCE_AND_LEGAL_REPORT.md`). Connectors must respect ToS and rate limits and should prefer ad-library endpoints over any form of scraping.

---

## 4. Canonical Ad Document (Normalized Schema)

A single, source-agnostic document should be produced for every ingested ad.

| Field | Type | Source examples |
|-------|------|-----------------|
| `ad_id` | string | external ad-library id |
| `source_platform` | enum | facebook, instagram, tiktok, google |
| `advertiser_name` | string | ad library |
| `brand` | string | derived / normalized |
| `title` / `description` | text | ad library creative copy |
| `creative_url` | string | object storage key after fetch |
| `landing_url` | string | ad library if available |
| `media_type` | enum | image, video, carousel |
| `country` / `region` / `city` | geo | ad library targeting metadata |
| `lat` / `lng` | float | reverse-geocoded (optional) |
| `category` / `product_type` | taxonomy | normalized from source |
| `gender` | enum | men, women, unisex, unknown |
| `age_group` | enum | target age bucket |
| `language` | enum | ar/fr/en/... |
| `start_date` / `end_date` | date | ad run window |
| `first_seen` / `last_seen` | datetime | crawl/ingest |
| `impressions` (if public) | number | optional |
| `is_active` | boolean | derived from run window |
| `attribution` / `license` | enum | compliance |

---

## 5. Data Plane & Storage Strategy

- **Metadata of record:** PostgreSQL (replacing SQLite for the ad-index workload) with **declarative range partitioning** on `first_seen` (monthly) and composite indexes `(platform, country, city, category, gender, first_seen)`.
- **Creative assets:** Cloudflare R2 / S3. Each ad gets a `manifest.json` (thumbnails, dimensions, pHash, object keys). Estimated ~250 KB per image ad and ~5 MB per video ad.
- **Embeddings:** separate vector store sized to the embedding dimension (e.g., 768-dim fp32 ≈ 3 KB/vector).
- **Hot cache:** Redis for popular facets, trending, and top-K results.

### Storage Sizing Model

| Scale | Ads | Metadata | Creatives (text+thumb) | Embeddings |
|-------|-----|----------|-------------------------|------------|
| 1M | 1M | ~2 GB | ~250 GB | ~4 GB |
| 10M | 10M | ~20 GB | ~2.5 TB | ~40 GB |
| 50M | 50M | ~100 GB | ~12.5 TB | ~200 GB |

---

## 6. Scaling & Performance Targets

- **Search latency:** p95 < 200 ms for faceted queries across 50M docs.
- **Recovery latency:** p95 < 500 ms for natural-language recovery (with pre-computed embeddings).
- **Ingest throughput:** ≥ 100 ads/sec per connector worker; horizontally scalable.
- **Availability:** search tier 99.9%; ingestion is asynchronous and can tolerate backpressure.

### Bottlenecks to Remove (from current design)

| Current bottleneck | Target remedy |
|--------------------|----------------|
| `LIKE '%q%'` full scans | Inverted index (managed search) |
| In-memory JSON ranking per request | Index-time boosting + top-K retrieval + reranker |
| SQLite single writer | PostgreSQL partitioned + search backend |
| No date-range index | Range partitioning + `first_seen` index |
| No dedupe | Deterministic key + perceptual hash |
| No semantic matching | Embeddings + hybrid retrieval |

---

## 7. Observability & Operations

- **Pipeline metrics:** connector success/error, ingest lag, dedupe rate, normalization failures, index staleness.
- **Search metrics:** latency percentiles, zero-result rate, facet distribution, recovery confirmation rate.
- **Cost metrics:** object storage growth, embedding compute, LLM token usage.
- **Alerting:** connector rate-limit/takedown, index lag > N minutes, storage growth anomalies, legal tombstone failures.
- **Reuse existing stack:** Prometheus/Grafana/Loki, Sentry, `infrastructure/health-monitor.js`, backups.

---

## 8. Migration & Coexistence (Zero-Disruption Path)

1. Keep SQLite as the existing marketplace source of truth.
2. Introduce a **read-model projection** that continuously/materializes marketplace ads + imported ads into the new search backend.
3. Run both old search and new discovery search in parallel during a transition window.
4. Decommission legacy search surfaces once parity and performance are proven (bounding risk from the multiple overlapping search implementations).

---

## 9. Recommended Technology Shortlist

| Concern | Recommended | Minimal alternative |
|---------|-------------|---------------------|
| Search / faceting | OpenSearch (managed) | Meilisearch or Typesense |
| Vector search | Qdrant (managed) | pgvector |
| Metadata of record | PostgreSQL (partitioned) | SQLite behind read-model (short-term) |
| Creative storage | Cloudflare R2 (already present) | S3 |
| Queue | BullMQ + Redis (already present) | — |
| Intent/NLU | Hosted LLM (or self-hosted SLM) | Rule-based extractor (temporary) |
| Embeddings | Multilingual E5/BGE or CLIP (images) | Word-level + attribute matching |
| Dedupe | perceptual hash (pHash) + simhash | Deterministic key only |

---

## 10. Architectural Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Search backend cost/ops | Adds new service to operate | Prefer managed; start with Meilisearch/Typesense for MVP |
| Data migration from SQLite | Downtime/risk | Read-model projection + dual-run |
| Embedding compute cost | High at scale | Batch embedding, cache, tiered storage |
| Connector rate limits/takedowns | Ingestion stalls | Backpressure, multi-tenant crawler queue, retries/backoff |
| Legal takedown latency | Compliance breach | Event-driven tombstone propagation to web cache + search + vectors |

---

*This document is part of the Phase 17.0 architecture audit package. It is a proposed design only; no implementation has been performed.*