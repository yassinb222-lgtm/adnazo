# Mobile Discovery Guide (Phase 15.3)

## Screens

| Screen | Path | Purpose |
|--------|------|---------|
| AdvancedSearchScreen | `mobile-app/src/screens/AdvancedSearchScreen.tsx` | Instant search, suggestions, recent |
| SearchResultsScreen | `mobile-app/src/screens/SearchResultsScreen.tsx` | Ranked results with scores |
| NearbyScreen | `mobile-app/src/screens/NearbyScreen.tsx` | Geo-based nearby listings/stores |
| TrendingScreen | `mobile-app/src/screens/TrendingScreen.tsx` | Trending keywords and categories |

## Navigation

Registered in `MainStack.tsx`:
- `AdvancedSearch`, `SearchResults`, `Nearby`, `Trending`

## API Integration

```
GET /api/search/v2?q=...
GET /api/search/suggestions?q=...
GET /api/search/trending
GET /api/search/nearby?lat=&lng=
GET /api/search/history (authenticated)
```

## Voice Search

Architecture-ready via `accessibilityLabel` on search input and pluggable `onSearch` handler for speech-to-text integration.

## Test IDs

- `advanced-search-screen`, `search-input`
- `search-results-screen`
- `nearby-screen`
- `trending-screen`
