# Public API Validation Report

**Phase:** 16.1  
**Date:** 2026-08-13  
**API Base:** http://127.0.0.1:3099  
**Pass Rate:** 100% (14/14)

---

## Endpoint Results

| Endpoint | Path | Status | Latency (ms) | Valid |
| --- | --- | --- | --- | --- |
| Home | / | 200 | 3 | ✅ |
| Health | /healthz | 200 | 1 | ✅ |
| Ready | /ready | 200 | 1 | ✅ |
| Search | /api/search?q=test | 200 | 3 | ✅ |
| Search V2 | /api/search/v2?q=test | 200 | 5 | ✅ |
| Ads | /api/ads | 200 | 2 | ✅ |
| Categories | /api/categories | 200 | 2 | ✅ |
| Countries | /api/countries | 200 | 1 | ✅ |
| Stores | /api/stores | 200 | 10 | ✅ |
| Recommendations Trending | /api/recommendations/trending | 200 | 6 | ✅ |
| Localization Locale | /api/localization/locale | 200 | 3 | ✅ |
| Localization Currencies | /api/localization/currencies | 200 | 1 | ✅ |
| Shipping Methods | /api/shipping/methods | 200 | 1 | ✅ |
| Shipping Methods (marketplace) | /api/marketplace/shipping-methods | 200 | 1 | ✅ |


---

## Performance Summary

| Metric | Value |
|--------|-------|
| Endpoints tested | 14 |
| Passed | 14 |
| Average latency | 3ms |

---

## Categories Verified

- Home, Search (v1 + v2), Ads, Categories, Countries, Stores
- Recommendations, Localization (locale + currencies), Shipping

**Public API Validation:** PASSED
