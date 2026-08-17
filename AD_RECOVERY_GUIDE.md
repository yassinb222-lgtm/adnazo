# Ad Recovery Guide
## Adnazo Discovery MVP — Phase 17.1

**Status:** Implemented
**Endpoint:** `POST /api/discovery/recover`

---

## 1. What Ad Recovery Does

Given a structured or natural-language description of a "lost" advertisement,
the recovery engine returns ranked candidates with scores and human-readable
match reasons.

Two ways to use it:

1. **Structured filters** — pass explicit fields.
2. **Natural language** — pass a free-text `query`; the assistant parses it into
   the same structured filters before retrieval.

---

## 2. Structured Recovery

### Request

```
POST /api/discovery/recover
Content-Type: application/json

{
  "country": "Morocco",
  "city": "Nador",
  "category": "Fashion",
  "gender": "men",
  "keyword": "black jacket",
  "platform": "meta",
  "date_range": "last_7_days",
  "limit": 20
}
```

### Response

```json
{
  "success": true,
  "parsed": {
    "country": "Morocco",
    "city": "Nador",
    "category": "Fashion",
    "gender": "men",
    "keyword": "black jacket",
    "platform": "meta",
    "date_range": "last_7_days"
  },
  "total": 1,
  "results": [
    {
      "ad": { "id": 12, "ad_title": "Men's Black Jacket Winter", "...": "..." },
      "score": 110,
      "reasons": ["contains_title:black", "city_match", "category_exact", "platform_match", "gender_match", "within_date_range"]
    }
  ]
}
```

---

## 3. Natural-Language Recovery

### Request

```
POST /api/discovery/recover
Content-Type: application/json

{
  "query": "I saw a men's black jacket ad in Nador on Facebook last week"
}
```

### What gets parsed

| Fragment | Field | Value |
|----------|-------|-------|
| "men's" | `gender` | `Men` |
| "black jacket" | `keyword` | `black jacket` |
| "jacket" | `category` | `Fashion` |
| "Nador" | `city` / `country` | `Nador` / `Morocco` |
| "Facebook" | `platform` | `meta` |
| "last week" | `date_range` | `last_7_days` |

The assistant understands Arabic, French, and English city/country/platform/
gender/category/date phrases (see `src/ai/ad-discovery-assistant.js`).

---

## 4. Scoring Model

`recover()` scores each candidate across six dimensions:

| Dimension | Max weight | Notes |
|-----------|-----------|-------|
| Keyword (title/desc/advertiser) | up to ~60+ | exact > prefix > contains |
| Fuzzy similarity (title/desc) | up to 35 | Levenshtein, only ≥ 0.5 similarity |
| Category | up to 30 | exact > subcategory > partial > fuzzy |
| Location | up to 40 | country +15, city +25 |
| Gender | 12 | exact; neutral +2 |
| Platform | 18 | exact |
| Date | up to 25 | within-range + recency bonus |

Candidates scoring 0 are dropped. Results are sorted descending by score.
`reasons` explain why each ad matched.

---

## 5. Filtering Semantics

- **`date_range`** accepts presets: `last_7_days`, `last_30_days`, `last_90_days`,
  `this_year`, `any`, or a `{ from, to }` object.
- **`platform`** uses canonical keys: `meta`, `google`, `adnazo`, `adnazo_store`
  (or friendly aliases like `facebook`, `instagram`, `tiktok`).
- **`gender`** values: `men`, `women`, `kids`, `all`. `all` is treated as no gender filter.
- **`country` / `city`** are matched case- and diacritic-insensitively.

---

## 6. Relevance Feedback

Every recovery attempt is recorded in `ad_recovery_events` with:
- the query + filters
- candidate count
- outcome (`pending`, `confirmed`, `dismissed`, `failed`)

`GET /api/discovery/analytics` exposes aggregate recovery success/failure stats.
Future phases can use `selected_ad_id` + `outcome` to tune ranking (learning-to-rank).

---

## 7. Best Practices

- Prefer the **natural-language** query when the user has a loose memory.
- Use **structured** fields when you already know exact values (faster, more precise).
- Combine category + keyword + city for the strongest precision on apparel/tiered queries.
- Do not pass both `query` and explicit filters to the natural-language path —
  the MVP treats an explicit filter set as already-structured.

---

*Part of the Phase 17.1 Discovery MVP.*