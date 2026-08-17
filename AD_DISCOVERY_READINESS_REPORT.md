# Adnazo — Cross-Platform Advertising Discovery Engine
## AD_DISCOVERY_READINESS_REPORT

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Classification:** Strategic Readiness Assessment
**Status:** NO CODE CHANGES — AUDIT ONLY

---

## 1. Executive Summary

Adnazo already operates a broad multi-domain marketplace (marketplace, stores, commerce, chat, AI assistant, analytics, mobile, revenue, localization, trust). The proposed "Cross-Platform Advertising Discovery Engine" is an **additive layer**, not a replacement of existing functionality.

The engine's promise is simple and valuable: *a user saw an ad on Facebook/Instagram/TikTok, lost it, and comes to Adnazo to re-find it using Country, City, Category, Product Type, Gender, Brand, Date Range, and Platform.*

**The platform has a meaningful head start** — it already models ads with `platform`, `country`, `city`, `category`, `brand`, `product_name`, `gender`, `ad_type`, and `ad_objective`; it already seeds `social_platforms` (Facebook, Instagram, TikTok, etc.); and it already has stub tables `ad_sources` and `imported_ads` for platform ingest. It also has Redis, BullMQ, object storage (R2/S3), and a monitoring stack.

**However, the gap between the current architecture and the target capability is large.** The current stack is built on a single SQLite database with no full-text index, no semantic/vector search, no LLM, and deterministic in-memory (JavaScript `Array.filter`/`Array.sort`) ranking. The AI assistant is keyword-matching, not natural-language. Scaling the current design to "tens of millions of advertisements" is not feasible without architectural change.

This report concludes with a **conditional GO** recommendation: the *product direction* is sound and the *schema/domain foundation* is reusable, but the *storage, search, AI, and compliance* layers must be re-architected before large-scale indexing begins.

### Headline Scores

| Dimension | Score | Rating |
|-----------|-------|--------|
| Readiness Score | **48 / 100** | Moderate-Low |
| Technical Risk Score | **78 / 100** | High |
| Infrastructure Risk Score | **80 / 100** | High |
| Legal Risk Score | **88 / 100** | Very High |

### Headline Estimates

| Metric | Estimate |
|--------|----------|
| Estimated Development Effort (lean MVP → full) | **9–18 months** (5–7 engineers for MVP; 12+ for full cross-platform+compliance) |
| Estimated Storage Requirements (10M–50M ads) | **2.5 TB – 12.5 TB** creatives + **20–100 GB** metadata + **40–200 GB** embeddings |
| Estimated Advertisement Volume Capacity (current) | **~500K–1M** active ads usable for interactive search |
| Estimated Advertisement Volume Capacity (target) | **50M–100M+** with managed search + PostgreSQL/vector store |

---

## 2. Scope of the Audit

The audit assessed the platform's ability to support ten capabilities:

1. Cross-platform advertisement indexing
2. Advertisement recovery engine
3. Unified advertisement search
4. AI-assisted advertisement discovery
5. Platform connectors
6. Large-scale advertisement cataloging
7. Geographic filtering
8. Ad metadata normalization
9. Search ranking for advertisements
10. Advertisement history and archival

For each, we classified the current state as **Reusable**, **Partial**, or **Missing** (table in Section 5).

---

## 3. What Already Exists (Reusable Foundation)

The following assets can be directly reused or lightly extended:

- **Domain model** — `ads` table already carries the exact filters the engine needs: `platform`, `country`, `city`, `category`, `brand`, `product_name`, `gender` (via column additions), `ad_type`, `ad_objective`, `status`, `created_at`, `is_archived`.
- **Platform taxonomy** — `social_platforms` is seeded with Facebook, Instagram, TikTok, YouTube, Snapchat, Pinterest, LinkedIn, X, Telegram, WhatsApp, with Arabic/English display names and ordering.
- **Ingest scaffolding** — `ad_sources` (name, api_url, status) and `imported_ads` (source_id, source_platform, source_url, ad_title, ad_description, advertiser_name, country, city, status, import_date) already exist with indexes on `source_id`, `source_platform`, `country`, `city`, `status`, `import_date`.
- **Search scoring utilities** — `src/discovery-utils.js` provides Arabic-normalization (NFD, أ→ا, ى→ي, ة→ه), Levenshtein edit distance, query correction, relevance scoring, similarity scoring, trending, and personalized recommendation heuristics.
- **Geo reference data** — Morocco cities, countries, currencies, languages, categories hierarchies already exist.
- **Ranking engine v2** — `src/search/ranking-engine.js` and `src/ai/recommendation-service.js` (content + collaborative hybrid) exist.
- **Geo search** — `src/location/geo-search.js` supports nearby ads/stores by lat/lng/radius.
- **Infrastructure** — Redis cache-aside (`infrastructure/redis-cache.js`), BullMQ queues incl. `imports`/`exports`/`media`/`analytics` (`infrastructure/queue.js`), background worker (`worker.js`), Cloudflare R2/S3 media storage, Prometheus/Grafana/Loki monitoring, Sentry error tracking, backups.
- **Mobile API** — device registration, auth tokens, FCM push, deep links, offline sync/cache, QR codes, mobile analytics.
- **AI module surface** — `POST /api/ai/search`, `/api/ai/recommend`, `/api/ai/chat`, `/api/ai/categorize`, moderation, fraud, smart tags, trends.

---

## 4. What Is Missing or Blocking

These are the critical gaps that prevent the full vision today:

1. **No inverted/full-text index.** Search is `LIKE '%q%'` or in-memory substring matching. Full scans do not scale.
2. **No semantic/vector search.** There is no embedding pipeline, no vector store, no "men's black jacket" concept resolution.
3. **No real LLM/NLU.** `ai-service.js` `aiAssistant()` is a hardcoded `if/else` keyword matcher. It cannot parse "I saw a men's black jacket advertisement in Nador last week on Facebook" into structured filters (`gender=men`, `category=Fashion/Jackets`, `city=Nador`, `date_range=last 7 days`, `platform=Facebook`).
4. **Single-writer SQLite.** `better-sqlite3` with WAL supports one writer and is a single file. Tens of millions of rows with concurrent interactive search + writes is not viable; there is no sharding/partitioning strategy.
5. **In-memory ranking at scale risk.** `aiSearch()`, `/api/ai-search`, and `/api/discovery/search` load all active ads and rank in JS — O(N) per request.
6. **No actual platform connectors.** `ad_sources` is a metadata table only. There is no HTTP client for Meta Ad Library, Google Ads Transparency Center, or TikTok Ad Library, and no normalization/ingestion pipeline.
7. **No creative/asset pipeline.** No bulk download, dedupe (perceptual hash), thumbnail generation, or rights management for ad creatives.
8. **No archival/retention/legal framework.** No GDPR erasure workflow, no retention schedule, no takedown/attribution workflow for third-party ad content.
9. **No date-range index on ads.** Search has `created_at` index but the discovery filter `date`/`date_range` is applied in JS, not with a partitioned/range-optimized query.
10. **Duplicate/overlapping search surfaces.** Multiple parallel search implementations (`search-routes`, `search-routes-v2`, `search-api`, `search-discovery-platform`, `ai-service`) create inconsistent ranking and maintainability burden.

---

## 5. Capability-by-Capability Matrix

| # | Capability | State | Notes |
|---|-----------|-------|-------|
| 1 | Cross-platform ad indexing | **Partial** | `ad_sources` + `imported_ads` scaffolds exist; no connectors/pipeline |
| 2 | Ad recovery engine | **Missing** | No "lost ad" recall workflow; no date-range search; no history targeting |
| 3 | Unified ad search | **Partial** | Multiple fragmented search implementations; no single canonical index |
| 4 | AI-assisted discovery | **Partial** | Keyword scoring + rules; no NLU/LLM; cannot parse natural-language queries |
| 5 | Platform connectors | **Missing** | No API clients; no ToS-compliant ingestion |
| 6 | Large-scale cataloging | **Missing** | SQLite single-writer; no FTS/partitioning/vector store |
| 7 | Geographic filtering | **Reusable** | Country/city columns + Morocco cities + geo-search exist |
| 8 | Ad metadata normalization | **Partial** | Schema supports fields, but no canonical normalization across platforms |
| 9 | Search ranking | **Partial** | Deterministic scoring + hybrid recommendation exist; no learned/vector ranking |
| 10 | History & archival | **Partial** | `ad_versions`, `ad_status_history`, `is_archived` exist for first-party ads; no third-party retention/legal archival |

---

## 6. Recommendation

**GO — conditionally, in three gated phases.** The direction is strategically sound and the domain model is reusable, but the foundation must be replaced before volume scaling. Implementation order and blockers are detailed in `IMPLEMENTATION_ROADMAP.md` and `PHASE_17_0_ARCHITECTURE_AUDIT.md`.

- **Phase A (Compliance + Legal First):** Define what can legally be indexed (ad-library APIs vs. scraping) and build the legal/retention framework.
- **Phase B (Search & Storage Re-architecture):** Introduce a managed search engine (OpenSearch/Elasticsearch or Meilisearch/Typesense) + optional vector store (pgvector/Qdrant), and either retain SQLite behind a read-model or migrate to PostgreSQL with partitioning.
- **Phase C (Connectors + AI + Mobile):** Build compliant connectors, add LLM query intent parsing, and ship Ad Discovery/Recovery/Unified Search screens.

---

## 7. Risk Summary

| Risk | Level | Primary Driver | Primary Mitigation |
|------|-------|----------------|--------------------|
| Technical | **High** | No FTS/semantic search; in-memory ranking; no LLM | Managed search engine + vector store + LLM intent layer |
| Infrastructure | **High** | SQLite single-writer, no partitioning | PostgreSQL (partitioned) or dedicated search backend + object storage |
| Legal | **Very High** | Social-platform ToS, ad-library access limits, copyright, GDPR | Ad-library-first ingestion; no scraping; retention/takedown framework |

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no code, database, or route changes.*