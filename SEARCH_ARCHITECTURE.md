# Search Architecture (Phase 15.3)

## Overview

Adnazo Intelligent Discovery Platform adds advanced search, ranking, geo-search, analytics, and marketplace intelligence on top of existing v1 search APIs.

## Components

| Module | Path |
|--------|------|
| Search Engine | `src/search/search-engine.js` |
| Ranking Engine | `src/search/ranking-engine.js` |
| Geo Search | `src/location/geo-search.js` |
| Search Analytics | `src/search/search-analytics.js` |
| Intelligence | `src/marketplace/intelligence-service.js` |
| Routes V2 | `src/modules/search/search-routes-v2.js` |
| Discovery SEO | `src/seo/discovery-seo.js` |

## Search Engine Features

- Full-text search across ads
- Fuzzy matching via Levenshtein distance
- Arabic normalization (أإآ→ا, ة→ه)
- Multi-language support (en, ar, fr)
- Synonym expansion from `search_synonyms`
- Suggestions from history, catalog, synonyms
- Recent searches and search history

## Ranking Factors (Configurable Weights)

| Factor | Default Weight |
|--------|----------------|
| Relevance | 0.30 |
| CTR | 0.10 |
| Conversion | 0.10 |
| Seller reputation | 0.15 |
| Store score | 0.10 |
| Freshness | 0.10 |
| Featured | 0.10 |
| Distance | 0.05 |

## API V2 (Additive)

```
GET /api/search/v2
GET /api/search/suggestions
GET /api/search/trending
GET /api/search/nearby
GET /api/search/intelligence  (JWT)
GET /api/search/history       (JWT)
GET /api/search/recommendations (JWT)
```

V1 endpoints at `/api/search` remain unchanged.

## Database Tables

`search_history`, `search_synonyms`, `search_analytics_daily`, `recent_searches`

## Backward Compatibility

- Existing `/api/search` routes untouched
- Recommendation service exports extended, not replaced
- Analytics events additive
