# Adnazo — Phase 17.0 Architecture Audit
## PHASE_17_0_ARCHITECTURE_AUDIT

**Phase:** 17.0 — Adnazo Ad Discovery Engine
**Type:** Architecture Audit Only
**Date:** 2026-08-13
**Status:** COMPLETE (Advisory) — NO CODE, SCHEMA, ROUTE, OR INFRASTRUCTURE CHANGES

---

## 1. Executive Summary

This audit evaluated Adnazo's readiness to add a **Cross-Platform Advertising Discovery Engine** — a layer where users re-find advertisements they previously saw on Facebook, Instagram, or TikTok using Country, City, Category, Product Type, Gender, Brand, Date Range, and Platform (and, ultimately, natural-language queries).

**Conclusion:** The *strategy is sound* and the *domain model is partially reusable*, but the *search, database, AI, and compliance layers are not ready* for the stated scale (tens of millions of ads). The platform has already modeled most discovery fields (`platform`, `country`, `city`, `category`, `brand`, `product_name`, `gender`, `ad_type`, `ad_objective`, `status`) and has stub tables `ad_sources` + `imported_ads`, plus strong infrastructure (Redis, BullMQ, R2/S3, CDN, monitoring). However, search is `LIKE`-based/in-memory, the AI assistant is a rule-based keyword matcher (not an LLM), and the database is a single-writer SQLite file with no full-text index or partitioning.

**Recommended:** Conditional **GO**, executed in three gates: (A) compliance/data-source legalisation, (B) search + storage re-architecture, (C) connectors + AI + mobile surfaces.

---

## 2. Required Scoring

| Dimension | Score (0–100) | Rating |
|-----------|---------------|--------|
| **Readiness Score** | **48** | Moderate-Low |
| **Technical Risk Score** (higher = riskier) | **78** | High |
| **Infrastructure Risk Score** (higher = riskier) | **80** | High |
| **Legal Risk Score** (higher = riskier) | **88** | Very High |

### Score Rationale

- **Readiness 48/100** — Domains/media/mobile/infrastructure are reusable; but search (no FTS/vector), AI (no NLU/LLM), storage (SQLite single-writer), and compliance (no framework) are all gaps. The reusable foundation is real but the core discovery capability is mostly missing.
- **Technical 78/100** — No inverted index, no semantic search, in-memory O(N) ranking, fragmented search surfaces, rule-based intent.
- **Infrastructure 80/100** — Single-writer DB + no partitioning + no read replicas; storage and queue/CDN/monitoring are strong but the serving data plane must be re-built.
- **Legal 88/100** — Platform ToS risk, copyright on creatives, data-protection obligations, and unfavorable/limited ad-library API access surface.

---

## 3. Required Estimates

| Estimate | Value |
|----------|-------|
| **Estimated Development Effort (lean MVP)** | **9–12 months**, 5–7 engineers |
| **Estimated Development Effort (full cross-platform + compliance + global)** | **12–18 months**, 12+ engineers |
| **Estimated Storage Requirements (10M ads)** | **~2.7 TB** (metadata ~20 GB, creatives ~2.6 TB, embeddings ~40 GB) |
| **Estimated Storage Requirements (50M ads)** | **~13 TB** |
| **Estimated Advertisement Volume Capacity (current)** | **~500K–1M active ads** for interactive search |
| **Estimated Advertisement Volume Capacity (target)** | **50M–100M+** with managed search + PostgreSQL/vector store |

---

## 4. Capability Readiness Matrix

| # | Capability | State |
|---|-----------|-------|
| 1 | Cross-platform advertisement indexing | Partial |
| 2 | Advertisement recovery engine | Missing |
| 3 | Unified advertisement search | Partial |
| 4 | AI-assisted advertisement discovery | Partial |
| 5 | Platform connectors | Missing |
| 6 | Large-scale advertisement cataloging | Missing |
| 7 | Geographic filtering | Reusable |
| 8 | Ad metadata normalization | Partial |
| 9 | Search ranking for advertisements | Partial |
| 10 | Advertisement history and archival | Partial |

---

## 5. GO / NO-GO Recommendation

### RECOMMENDATION: CONDITIONAL GO

**GO**, provided the following preconditions are met before building connectors or ingesting third-party ads:

1. ✅ Confirm a **legal data-acquisition path** (Meta Ad Library API, TikTok Ad Library, or licensed data) — no scraping.
2. ✅ Ratify a **no-scraping policy** and data-source registry.
3. ✅ Freeze the **target search + storage architecture** (managed search engine + faceted index + vector store + partitioned metadata).
4. ✅ Accept a **phased rollout** (lean MVP first; AI/semantic search after).

If these preconditions cannot be met, the recommendation flips to **NO-GO for third-party ingestion** (a marketplace-only discovery MVP remains viable).

---

## 6. Top 20 Blockers

Ranked by impact to the discovery vision:

1. **No full-text/inverted index** — search is `LIKE '%q%'`; full scans across millions of ads are non-viable.
2. **No semantic/vector search** — "black jacket" ≠ "dark puffer coat"; the flagship recovery query fails.
3. **No NLU/LLM** — the AI assistant is a hardcoded `if/else` keyword matcher; cannot parse "…last week…on Facebook".
4. **Single-writer SQLite** — one file, one writer; no horizontal read scaling or partitioning.
5. **Legal: platform ToS + copyright on creatives** — rehosting/scraping risk (Very High).
6. **No date-range index/partitioning** — "last week" filter applied in JS, not index-backed.
7. **In-memory O(N) ranking** — `aiSearch()` / `/api/ai-search` / `/api/discovery/search` load all rows per request.
8. **No platform connectors** — `ad_sources` is metadata only; no Meta/Google/TikTok ingestion.
9. **No dedupe pipeline** — no deterministic key or perceptual hash; duplicates will pollute the catalog.
10. **No creative/asset pipeline** — no bulk fetch, thumbnail generation, or rights management.
11. **No compliance framework** — no takedown/erasure tombstone, retention, or attribution UI.
12. **Fragmented search surfaces** — 8 overlapping implementations with inconsistent ranking.
13. **No color attribute / product_type taxonomy** — required facets for recovery queries are not modeled.
14. **No recovery confirmation feedback loop** — no mechanism to learn from "this is it".
15. **Schema drift risk** — `SERIAL`-based `.sql` migrations vs. runtime SQLite bootstrap diverge.
16. **No multilingual embeddings** — Arabic/French/English semantic matching absent.
17. **No learned/LTR ranking** — only deterministic scoring; no relevance feedback signal.
18. **Ad-library access uncertainty** — Google Transparency Center lacks a comparable public API.
19. **Video-heavy storage growth** — 40%+ video skews storage to multi-TB quickly.
20. **No dedicated discovery/recovery API** — the mobile surfaces have no canonical backend contract.

---

## 7. Top 20 Opportunities

1. **Reuse existing ad domain model** — most discovery filters already exist on `ads`.
2. **Reuse `social_platforms` taxonomy** — Facebook/Instagram/TikTok/etc. already seeded bilingually.
3. **Reuse `ad_sources` + `imported_ads` scaffolds** — a foundation for compliant connectors.
4. **Strong Arabic normalization** (`src/discovery-utils.js`) — a real competitive edge for MENA.
5. **Mature infrastructure** — Redis, BullMQ (`imports/media/analytics` queues), R2/S3, CDN, Prometheus/Grafana/Loki, Sentry.
6. **Existing geo-search + Morocco cities** — geographic filtering ready to extend.
7. **Hybrid recommendation service** — reusable for "similar ads" post-recovery.
8. **Ad listings already carry date/gender/ad_type** — time and attribute filtering are close.
9. **Mobile shell ready** — auth, push (FCM), deep links, QR, offline cache, PWA, analytics.
10. **Untapped search demand** — a "lost ad" recovery UI is a differentiated, defensible feature.
11. **SEO/landing-page machinery** (`src/seo/discovery-seo.js`) — search landing pages for ad terms.
12. **Object storage/CDN already operational** — creatives have a home.
13. **Bilingual (AR/FR/EN) i18n** — trilingual market served.
14. **Audit logging already exists** (`audit_logs`) — compliance audit trail foundation.
15. **Trust/verification system** — advertiser reputation can enrich imported-ad trust signals.
16. **Retention/analytics foundations** — `search_logs`, `trending_searches`, `search_analytics`.
17. **Bullet queue backpressure already modeled** — retries/backoff available for connectors.
18. **Deep-link + QR reuse** — "share this recovered ad" is nearly free.
19. **PWA parity path** — same three screens on web + mobile.
20. **Additive read-model pattern** — can decouple discovery from the monolith without regression risk.

---

## 8. Recommended Implementation Order

1. **Phase 0 — Legal & Data-Source Gate (0–4 weeks)**
   Legal review; Meta Ad Library API application; TikTok/Google access decision; no-scraping policy; search/storage ADRs.

2. **Phase 1 — Search & Indexing Foundation (4–12 weeks)**
   Canonical ad document; indexing pipeline; managed search backend; faceted API; backfill marketplace ads; date/geo/platform/gender/brand/category filters.

3. **Phase 2 — Compliant Connectors (8–18 weeks, parallel)**
   Connector framework; Meta Ad Library connector (FB+IG); normalization/attribution; creative asset pipeline; TikTok/Google as access allows; takedown tombstone.

4. **Phase 3 — AI-Assisted Discovery & Recovery (12–24 weeks)**
   Intent/slot parser (rules → LLM); taxonomies (color/product_type/gender); date parsing; embeddings + vector retrieval; reranker + confirmation feedback.

5. **Phase 4 — Mobile & Web Surfaces (16–28 weeks, parallel)**
   Ad Discovery Screen; Ad Recovery Screen; Unified Search Screen; AR/FR/EN + thumbnails + deep links.

6. **Phase 5 — Scale, Retention & Observability (20–40 weeks)**
   PostgreSQL partitioning or search-cluster scale; tiered storage + retention; LTR ranking; compliance automation; multi-region.

---

## 9. Final Verdict

| Question | Answer |
|----------|--------|
| GO / NO-GO | **Conditional GO** (legal + architecture preconditions first) |
| Readiness | **48/100** — direction good, foundation reusable, engine mechanics insufficient |
| Biggest technical risk | No full-text/semantic search + in-memory ranking |
| Biggest infrastructure risk | Single-writer SQLite, no partitioning/replicas |
| Biggest legal risk | Platform ToS, copyright, and ad-library access limits |
| Nearest path to value | Ship a **rule-based structured-filter discovery MVP** on a lean search engine before adding LLM/semantic layers |

---

## 10. Audit Package Files

1. `AD_DISCOVERY_READINESS_REPORT.md`
2. `AD_DISCOVERY_ARCHITECTURE.md`
3. `SEARCH_GAP_ANALYSIS.md`
4. `DATABASE_SCALABILITY_REPORT.md`
5. `AI_DISCOVERY_READINESS.md`
6. `MOBILE_DISCOVERY_READINESS.md`
7. `INFRASTRUCTURE_CAPACITY_REPORT.md`
8. `COMPLIANCE_AND_LEGAL_REPORT.md`
9. `IMPLEMENTATION_ROADMAP.md`
10. `PHASE_17_0_ARCHITECTURE_AUDIT.md` (this document)

---

*This document completes the Phase 17.0 architecture audit. It is advisory only: no code, database tables, routes, or configuration were created or modified.*