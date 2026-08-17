# Adnazo Ad Discovery Engine
## IMPLEMENTATION_ROADMAP

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** PROPOSED PLAN — NOT STARTED

> This is a phased, gated implementation roadmap for the Cross-Platform Advertising Discovery Engine. No work has begun; this document is advisory.

---

## 1. Guiding Strategy

Adopt **compliance-first**, **search-first**, **incremental** delivery:

1. Solve the legal/data-source problem before writing connectors.
2. Re-architect search/storage before advertising large-scale indexing.
3. Ship a lean MVP (one country, limited platforms, structured filters) end-to-end before adding AI/semantic complexity.

---

## 2. Phase 0 — Legal & Architecture Gate (Weeks 0–4)

**Objective:** Make GO/NO-GO decisions on data access and freeze the target architecture.

| # | Work item | Output |
|---|-----------|--------|
| 0.1 | Engage legal counsel; review Meta/Google/TikTok terms | Legal memorandum |
| 0.2 | Apply for Meta Ad Library API access | Access approval + purpose statement |
| 0.3 | Confirm TikTok Ad Library / Google data access pathway | Access decision |
| 0.4 | Ratify "no-scraping" policy + data-source registry | Policy + registry schema |
| 0.5 | Select search backend (Meilisearch/Typesense vs OpenSearch) and vector store | ADR |
| 0.6 | Confirm storage partitioning approach (PostgreSQL vs SQLite read-model) | ADR |

**Gate:** Proceed only if a compliant data-acquisition path is confirmed.

---

## 3. Phase 1 — Search & Indexing Foundation (Weeks 4–12)

**Objective:** Establish the canonical ad document and an index that supports structured faceted search.

| # | Work item | Output |
|---|-----------|--------|
| 1.1 | Define canonical ad document + normalization rules | Schema contract |
| 1.2 | Build indexing pipeline (normalize → dedupe → enrich → bulk index) | Pipeline |
| 1.3 | Stand up search backend + create indexes/facets | Search cluster |
| 1.4 | Build `POST /api/ad-discovery/search` + `GET /api/ad-discovery/facets` | API |
| 1.5 | Backfill existing marketplace ads into the index | Backfill |
| 1.6 | Project marketplace ads + imported ads incrementally | Read-model projection |
| 1.7 | Add date-range, geo, platform, gender, brand, category filtering | Faceted search |
| 1.8 | Instrument latency, zero-result, facet coverage | Metrics |

**Gate:** Faceted search p95 < 200 ms against the backfilled catalog.

---

## 4. Phase 2 — Compliant Platform Connectors (Weeks 8–18, parallel)

**Objective:** Build the first legal ingestion path.

| # | Work item | Output |
|---|-----------|--------|
| 2.1 | Build connector framework (rate-limit, backoff, backpressure, retries) | Framework |
| 2.2 | Meta Ad Library connector (Facebook + Instagram) | Connector |
| 2.3 | Normalize/attribute/tag source + license | Normalized docs |
| 2.4 | Creative fetch pipeline via object storage (thumbnail + manifest) | Asset pipeline |
| 2.5 | TikTok / Google connectors (subject to access) | Connector(s) |
| 2.6 | Takedown/erasure tombstone propagation | Compliance flow |

**Gate:** Connectors produce compliant, attributed, deduplicated ads at ≥100 ads/sec/connector.

---

## 5. Phase 3 — AI-Assisted Discovery & Recovery (Weeks 12–24)

**Objective:** Enable the flagship natural-language recovery query.

| # | Work item | Output |
|---|-----------|--------|
| 3.1 | Intent/slot parser (rule-based first; LLM structured output second) | NLU service |
| 3.2 | Entity/attribute taxonomies (category, color, gender, product_type) | Taxonomies |
| 3.3 | Relative date parsing ("last week", "yesterday") | Date parser |
| 3.4 | Text embeddings + vector store + hybrid retrieval | Vector search |
| 3.5 | Reranker + confirmation-feedback loop | Ranking + feedback |
| 3.6 | `POST /api/ad-discovery/recover` + `POST /api/ad-recovery/confirm` | Recovery API |

**Gate:** Recovery query resolves to structured filters and returns relevant candidates; confirmation rate is the KPI.

---

## 6. Phase 4 — Mobile & Web Surfaces (Weeks 16–28, parallel)

**Objective:** Deliver the three screens.

| # | Work item | Output |
|---|-----------|--------|
| 4.1 | Ad Discovery Screen (facets + pagination + thumbnails) | Mobile + web |
| 4.2 | Ad Recovery Screen (NL input + confirm + deep link) | Mobile + web |
| 4.3 | Unified Search Screen (single canonical endpoint) | Mobile + web |
| 4.4 | Creative thumbnail CDN + lazy loading + i18n (ar/fr/en) | UX |
| 4.5 | Deep links + optional "remind me" push | Retention |

**Gate:** All three screens shipped in AR/FR/EN with offline-tolerant caching.

---

## 7. Phase 5 — Scale, Retention & Observability (Weeks 20–40)

**Objective:** Harden for tens of millions of ads.

| # | Work item | Output |
|---|-----------|--------|
| 5.1 | PostgreSQL partitioning (monthly) or scale search cluster | Scale |
| 5.2 | Tiered object storage + creative retention policy | Cost |
| 5.3 | Advanced ranking (LTR) + visual similarity (optional) | Quality |
| 5.4 | Full compliance automation (retention, audit, takedown SLA) | Compliance |
| 5.5 | Multi-region deployment + capacity planning | Reliability |

---

## 8. Readiness Gates & Exit Criteria

| Gate | Exit criterion |
|------|----------------|
| Phase 0 | Compliant data path confirmed; no-scraping policy ratified |
| Phase 1 | Faceted search p95 < 200 ms on backfilled catalog |
| Phase 2 | Compliant connectors ≥100 ads/sec with attribution/retention |
| Phase 3 | Recovery confirmation rate ≥ target; NLU parses flagship query |
| Phase 4 | Three screens live in AR/FR/EN |
| Phase 5 | 10M+ ads with stable latency and retention/takedown SLA |

---

## 9. Team & Effort Estimate

| Phase | Eng effort (approx.) | Notes |
|-------|----------------------|-------|
| Phase 0 | 0.5–1 FTE-month + legal | Mostly decisions |
| Phase 1 | 3–4 engineers, ~2 months | Search + pipeline |
| Phase 2 | 3–4 engineers, ~3 months | Connectors + compliance |
| Phase 3 | 3–4 engineers, ~3 months | NLU + embeddings + ranking |
| Phase 4 | 2–3 engineers, ~3 months | Mobile + web |
| Phase 5 | 2–3 engineers, ongoing | Scale + ops |

**Total lean MVP (Phase 0–4): ~9–12 months** with 5–7 engineers.
**Full cross-platform + compliance + global scale: 12–18 months.**

---

## 10. Risks to the Roadmap

| Risk | Mitigation |
|------|-----------|
| Legal/access changes | Phase 0 gate + ongoing legal review + licensed-data fallback |
| New search engine ops burden | Managed offering; lean engine for MVP |
| Video storage explosion | Tiering + retention + thumbnail-only in search doc |
| Fragmenting existing marketplace | Additive read-model; no rip-and-replace |
| Over-building AI before data is legal | Hard Phase 0 gate; rule-based MVP first |

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no code changes.*