# Adnazo Ad Discovery Engine
## AI_DISCOVERY_READINESS

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NO CODE CHANGES

---

## 1. Purpose

Assess whether the current AI assistant can support the flagship natural-language query:

> *"I saw a men's black jacket advertisement in Nador last week on Facebook."*

And define exactly what must be added.

---

## 2. Current AI Landscape

### 2.1 Where AI Lives

| Component | File | What it does |
|-----------|------|--------------|
| AI routes | `src/modules/ai/ai-routes.js` | Exposes `/api/ai/search`, `/recommend`, `/categorize`, `/generate-seo`, `/generate-description`, `/moderate-content`, `/detect-fraud`, `/chat`, `/trends`, `/insights` |
| AI service | `ai-service.js` | 20+ functions: search, recommend, product/ad match, trends, fraud, spam, moderation, categorization, smart tags, SEO, description generation, analytics, chat, brand intelligence, competitor analysis, behavior, demand prediction, marketplace insights |
| Discovery utils | `src/discovery-utils.js` | Arabic-normalization, spelling correction, scoring |
| AI recommendation (v2) | `src/ai/recommendation-service.js` | Hybrid content + collaborative recommendations |
| Marketplace assistant | `src/ai/marketplace-assistant.js`, `src/ai/discovery-assistant.js`, `src/ai/personal-shopper.js` | Higher-level assistant services |
| Assistant routes | `src/modules/ai/assistant-routes.js` | Additional chat routing |

### 2.2 The Core Assistant Is Rule-Based, Not an LLM

`ai-service.js` `aiAssistant()` (and its sibling `aiChat()`) is a hardcoded `if/else` chain:

```js
if (msg.includes('hello') || msg.includes('hi') || msg.includes('salam')) {
    answer = 'Hello! ...';
} else if (msg.includes('search') || msg.includes('find')) {
    answer = 'I can help you search ...';
} else if (msg.includes('recommend') || msg.includes('suggest')) {
    ...
} else {
    answer = 'I understand you're asking about "' + message + '" ...';
}
```

**Conclusion:** There is **no LLM, no NLU, no intent classification, no slot filling, and no entity extraction** in the assistant path. The "AI" features are deterministic heuristics (keyword score, similarity, trending).

---

## 3. Can It Answer the Recovery Query? — No

### The target query decomposes into structured slots:

| Fragment | Type | Value |
|----------|------|-------|
| "men's" | `gender` | men |
| "black" | `color` attribute | black |
| "jacket" | `category/product_type` | Fashion → Jackets/Outerwear |
| "Nador" | `city` | Nador |
| "last week" | `date_range` | last 7 days |
| "Facebook" | `platform` | Facebook |

### What the current system would do

1. `aiAssistant(message)` matches keywords only. It would likely fall to the `else` branch and return a canned answer.
2. `aiSearch(query)` lowercases and checks `searchable.includes(q)` across each ad's fields.
3. Because the query contains mixed free-text and structured values, the substring match fails → **zero or wrong results**.
4. No date, platform, gender, or color extraction occurs.

### Verdict

The AI is **not ready** for natural-language ad recovery. The deterministic search underneath is also insufficient (see `SEARCH_GAP_ANALYSIS.md`).

---

## 4. What Must Be Added

### 4.1 Query Intent Parser (NLU) — Critical

An **intent + slot-filling layer** that maps free text to a structured query:

```
Input:  "I saw a men's black jacket advertisement in Nador last week on Facebook"
Output: {
  intent: "recover_ad",
  entity: "ad",
  filters: {
    gender: "men",
    color: "black",
    category: "Fashion",
    product_type: "Jacket",
    city: "Nador",
    date_range: { from: <now - 7d>, to: <now> },
    platform: "facebook"
  }
}
```

Options:
- **LLM with function calling / JSON output** (recommended) — robust for multilingual and arbitrary phrasing.
- **Rule-based / gazetteer extractor** — fast start, limited recall, poor generalization.
- **Hybrid** — rules for structured values (city/platform/date) + LLM for concept understanding.

### 4.2 Entity & Attribute Taxonomies

- **Category/product-type taxonomy** — map "jacket" → Fashion/Outerwear (the platform already has categories; needs `product_type` granularity).
- **Color attribute** — currently not modeled; color must be extractable and indexable as a facet.
- **Gender enum** — already partially present via `add_target_gender.sql`; must be populated and facetable.
- **City gazetteer** — Morocco cities exist; require city normalization for synonyms (e.g., "Nador" vs. "الناظور").

### 4.3 Date/Time Parsing

- Parse relative expressions: "last week", "yesterday", "3 days ago", "last month".
- Convert to absolute `first_seen`/`last_seen` range.
- Feed the range to a **range-partitioned index** (not JS string matching).

### 4.4 Embedding / Semantic Matching — Critical

- Text embeddings to match "black jacket" ≈ "dark puffer coat" / "سترة سوداء".
- Multilingual support (Arabic/French/English) — the market is trilingual.
- Optionally image embeddings for visual recall ("looks like the ad I remember").

### 4.5 Reranking & Feedback

- A reranker over retrieved candidates (cross-encoder or LTR).
- A **confirmation loop** — user clicks "this is it" → store the positive label and improve ranking.

### 4.6 Conversation/Context (optional but valuable)

- Multi-turn clarification: "Was it a video or image?" → `media_type`; "Which brand?" → `brand` facet.
- The current `aiChat` stores sessions/messages but has no real dialogue state.

---

## 5. Reusability Assessment

### Reusable

- `src/discovery-utils.js` Arabic normalization (أ→ا, ى→ي, ة→ه) — valuable for matching.
- `src/ai/recommendation-service.js` — reusable for post-hoc "similar ads".
- `social_platforms` taxonomy — platform normalization.
- Existing category/interests/cities reference data.
- The AI route/worker scaffolding (extend with a new intent service).

### To Replace/Build

- The rule-based `aiAssistant`/`aiChat` answer branch as the primary recovery interface.
- The `aiSearch` all-rows in-memory scan must be backed by the new search index.
- No LLM/embedding dependency exists today — introduce one (hosted or self-hosted).

---

## 6. Model & Cost Considerations

| Concern | Guidance |
|---------|----------|
| Intent parsing | Small, fast, cheap; can use a hosted LLM with structured output or a fine-tuned SLM |
| Embeddings | Multilingual text model (E5/BGE or equivalent); optional CLIP for images |
| Latency | Intent parse < 200 ms; embedding < 150 ms per query (cache if repeated) |
| Cost | Batch embed at ingest; cache hot embeddings in Redis/vector store |
| Data residency | Prefer providers or self-hosted models compliant with target jurisdictions (Morocco/EU) |

---

## 7. Recommended AI Architecture (Phased)

```
User natural language
        │
        ▼
[ Intent / Slot Parser ]  (LLM + rules hybrid)
        │ structured query
        ▼
[ Search Retrieval ]  (full-text + vector hybrid)
        │ top-K
        ▼
[ Reranker ]  (cross-encoder / LTR + freshness + engagement)
        │
        ▼
[ Confirmation Feedback ]  (store positive/negative label → future ranking)
```

- **Phase 1:** rules + gazetteer intent extractor (no LLM) → ship minimal recovery on structured filters.
- **Phase 2:** LLM function-calling intent + text embeddings + hybrid retrieval.
- **Phase 3:** visual similarity + multi-turn clarification + feedback-tuned LTR.

---

## 8. Verdict

| Question | Answer |
|----------|--------|
| Can current AI support the recovery query? | **No** |
| Primary missing capability | Natural-language intent + slot filling, and semantic/vector search |
| Effort to close | Moderate-high: introduce LLM/NLU + embeddings + reranker |
| Near-term shortcut | Rule-based structured filter search (no LLM) can deliver a usable MVP |

**AI Discovery Readiness: Low. The assistant must be upgraded from keyword matching to intent-based retrieval.**

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no code changes.*