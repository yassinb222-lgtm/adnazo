# Adnazo Ad Discovery Engine
## SEARCH_GAP_ANALYSIS

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NO CODE CHANGES

---

## 1. Purpose

This document analyzes the existing search, discovery, recommendation, and AI-search implementations and identifies the specific gaps that prevent the platform from serving as a cross-platform advertisement discovery engine.

---

## 2. Inventory of Existing Search Surfaces

The platform currently has **multiple, overlapping search implementations**, which is itself a finding.

| # | Surface | File | Method | Notes |
|---|---------|------|--------|-------|
| 1 | Global search (v1) | `src/modules/search/search-routes.js` `GET /api/search` | SQL `LIKE '%q%'` + JS filter | Searches ads, products, brands, advertisers, categories, cities |
| 2 | Global search (v1 override) | `src/modules/search/search-routes.js` (last handler) | `ILIKE` (converted to `LIKE`) | Duplicate route; narrower |
| 3 | Search V2 | `src/modules/search/search-routes-v2.js` `GET /api/search/v2` | `search-engine.js` + `ranking-engine.js` | Adds geo (nearby), history, suggestions, recommendations |
| 4 | AI search | `src/modules/search/search-routes.js` `GET /api/ai-search` | Loads ALL active ads + ranks in JS | O(N) in-memory; no index |
| 5 | AI search (module) | `src/modules/ai/ai-routes.js` `POST /api/ai/search` → `ai-service.js` | Loads ALL ads/products/brands + JS filter | Same O(N) problem |
| 6 | Discovery search | `src/modules/search/search-routes.js` `POST /api/discovery/search` | Loads ALL active ads + JS filter | Date filter applied in JS |
| 7 | Legacy search API | `search-api.js` | SQL | Additional surface |
| 8 | Discovery platform | `search-discovery-platform.js` | JS scoring | Another surface |

**Impact:** Inconsistent ranking, duplicated query logic, and maintenance risk. There is no single canonical search index or ranking function.

---

## 3. Search Mechanics Today

### 3.1 Tokenization & Matching

- **`LIKE '%q%'` with `ESCAPE '\\'`** — literal substring matching. No tokenization, stemming, synonyms, or fuzzy matching at query time.
- **ILIKE is mapped to LIKE** in `db.js` (`/\bILIKE\b/g → LIKE`), so case-insensitivity is lost at the SQL layer.
- **No full-text index** — no SQLite FTS5, no Elasticsearch/Meilisearch/Typesense. A project-wide search for `FTS5`, `MATCH AGAINST`, `elasticsearch`, `meilisearch`, `typesense`, `CREATE VIRTUAL TABLE` returned **zero** matches.

### 3.2 Relevance Scoring

Scoring is deterministic and in-memory:

- `src/discovery-utils.js`:
  - `normalizeSearchText()` — NFD diacritic strip + Arabic normalization (أإآ→ا, ى→ي, ة→ه).
  - `editDistance()` — Levenshtein.
  - `correctSearchQuery()` — spell correction against a vocabulary built from ALL ads.
  - `scoreSearchResult()` — exact > prefix > term-include, capped popularity boost.
  - `scoreAdMatch()` — counts term hits in a concatenated haystack.
  - Similarity scoring (`scoreAdSimilarity`) for recommendations.
- `src/ai/recommendation-service.js` — hybrid content + collaborative.
- `src/search/ranking-engine.js` — deterministic ranking with optional geo boost.

**Strengths:** Arabic normalization is strong and genuinely valuable for the Moroccan/multilingual market. The scoring utilities are reusable.

**Limitations:** All scores are computed per-request over full result sets, with no learned ranking, no semantic/vector matching, and no index-time boosting.

---

## 4. Gap Analysis Table

For each target capability, we list current state and the specific gap.

| Target capability | What exists | What is missing | Severity |
|-------------------|-------------|-----------------|----------|
| Unified ad search | 8 fragmented search surfaces | Single canonical index + one query path | High |
| Full-text search | `LIKE` substring + JS `includes` | Inverted index (tokenization, stemming, fuzzy, synonyms) | Critical |
| Semantic search | none | Embeddings + vector similarity ("black jacket" ≈ "puffer coat") | Critical |
| Faceted filtering | JS filter on country/city/category/brand/platform/price | Server-side aggregations + facet counts + date-range index | High |
| Geographic filtering | country/city columns + geo-search (nearby) | City-level accuracy for imported ads; pre-filtered geo index | Medium |
| Date-range search | `created_at` index only; discovery `date` filter in JS | Range partitioning + `first_seen`/`last_seen` indexes | High |
| Ranking quality | deterministic scoring | Learned/LTR model + vector hybrid + feedback loop | High |
| Spell correction | Levenshtein against full vocabulary (O(V) per query) | Dictionary-backed corrector + typo-tolerant index | Medium |
| Multilingual/AR support | Arabic normalization | Arabic tokenization/stemming + multilingual embeddings | Medium |
| Query intent (NLU) | none (keyword matching only) | LLM/slot-filling to parse natural-language queries | Critical |
| Personalization | interest-based recommendations | session-aware ranking + recovery feedback | Medium |
| Search analytics | `search_logs`, `trending_searches`, `search_analytics` | Click/confirmation-based relevance feedback | Medium |

---

## 5. The "Recovery Query" Walkthrough

The flagship use case: *"I saw a men's black jacket advertisement in Nador last week on Facebook."*

### How the current system would handle it

1. `GET /api/ai-search?q=men's black jacket advertisement in Nador last week on Facebook`
2. `aiSearch()` loads **all** active ads.
3. `normalizeSearchText` produces a single lowercased, diacritic-stripped string.
4. `includesQuery()` checks whether each ad's fields contain the *entire normalized phrase* (or individual terms).
5. Score/rank and return top 8.

**Result:** Every token must literally appear in one ad's concatenated fields. This query will almost certainly return **zero results**, because:
- "men's" / "last week" / "Nador" / "Facebook" are structured attributes, not necessarily in free-text description.
- No date-range is extracted; "last week" is not parsed.
- "black jacket" is a semantic product concept; an ad may say "dark puffer" and be missed.
- "Facebook" would only match if the ad's `platform` column is `Facebook` AND the searchable text includes the string.

### What is required

| Query fragment | Required capability |
|----------------|---------------------|
| "men's" | `gender` facet extraction |
| "black" | color attribute facet (currently not modeled) |
| "jacket" | category/product-type taxonomy inference |
| "Nador" | city normalization (Nador exists in Morocco cities data) |
| "last week" | relative date-range parsing |
| "Facebook" | platform facet extraction |
| (implicit "ad") | media/entity-type recognition |

This requires an **NLU intent parser + structured facet search**, not keyword search. This is the single largest functional gap.

---

## 6. Reusable vs. To-Build

### Reusable (keep and extend)

- `src/discovery-utils.js` Arabic normalization and edit-distance primitives.
- `src/search/ranking-engine.js`, `src/ai/recommendation-service.js`.
- `src/location/geo-search.js` and Morocco cities/countries reference data.
- `social_platforms` taxonomy.
- `search_logs` / `trending_searches` / `search_analytics` tables.

### To build (new)

1. **Canonical search document + indexing pipeline** (flatten ads + imported ads).
2. **Managed search backend** (inverted + faceted) — Meilisearch/Typesense for lean start, OpenSearch for scale.
3. **Vector store + embedding pipeline** (text, optional image).
4. **NLU intent parser** (LLM-based slot filling → structured query).
5. **Canonical ranking service** (BM25 + vector fusion + LTR reranker).
6. **Recovery feedback loop** (confirm/deny → improve ranking).

### To deprecate (bounded migration)

- The eight overlapping search surfaces, consolidated into a single search service with clear contracts.

---

## 7. Ranking Model (Recommended)

A staged ranking that progresses from cheap filtering to expensive reranking:

```
Query (text + filters + geo + date)
   │
   ├─ 1. Filter (platform, country, city, category, gender, date_range)
   ├─ 2. Retrieve (BM25/full-text + vector top-K, hybrid fusion)
   └─ 3. Rerank (cross-encoder/LTR + popularity + freshness + confirmation feedback)
```

Fields to boost: `title`, `brand`, `product_name`, `category`, `description` (weighted), plus recency and engagement.

---

## 8. Metrics & Acceptance Criteria (proposed)

- **Zero-result rate** on structured recovery queries < 5% (after index warm).
- **p95 latency** < 200 ms faceted; < 500 ms natural-language recovery @ 50M docs.
- **Recovery confirmation rate** (user confirms correct ad) monitored as the primary relevance KPI.
- **Facet coverage** for platform, country, city, category, gender, date-range on 100% of indexed ads.

---

## 9. Conclusion

The platform has a **reusable search-scoring domain layer** and strong Arabic normalization, but **no full-text engine, no semantic search, and no query-intent parsing**. The most important single gap is the inability to convert a natural-language recovery query into structured, facet-filtered search. Search is the highest-priority area to re-architect before cross-platform discovery can ship.

**Search Readiness: Low → Moderate (foundation reusable, mechanics insufficient).**

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no code changes.*