# Search Analytics Report (Phase 15.3)

## Metrics Tracked

| Metric | Storage |
|--------|---------|
| Top searches | `search_analytics_daily` |
| Zero-result searches | `zero_result_count` column |
| Trending keywords | Day-over-day growth |
| Search CTR | clicks / searches |
| Search conversions | `conversion_count` |
| Revenue attribution | `revenue` column |

## Analytics Events (Phase 14.5)

- `search_zero_results`
- `search_click`
- `search_conversion`
- `search_trending`

## Dashboard API

`searchAnalytics.getDashboard()` returns top searches, zero results, trending, overall CTR, and revenue attribution.

## Integration

Search v2 automatically records metrics on each query via `recordSearchMetric()`.
