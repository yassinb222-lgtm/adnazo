# Phase 4 — Performance Report

Generated for **Adnazo Mobile** after Performance & Production Readiness work.

## Measurement Methodology

Instrumentation lives in `src/utils/performanceMetrics.ts`:

| Metric | Mark |
|--------|------|
| App startup | `app.startup` — from JS bundle entry to auth bootstrap complete |
| Screen render | `screen.{Name}` — mount to first layout |
| Search latency | `search.latency` — query submit to API response |
| Image load | `image.load` — FastImage load start to end |

Access runtime data via `getPerformanceReport()` (dev console or diagnostics hook).

## Estimates (vs. Phase 3 baseline)

| Area | Before | After (est.) | Notes |
|------|--------|--------------|-------|
| **Scroll FPS (list screens)** | ~45–52 FPS | **~58–60 FPS** | FlashList recycling on Home, Search, Favorites, Ads |
| **Memory (list scroll)** | ~180–220 MB | **~140–170 MB** | Pagination + FlashList view pooling |
| **Memory (images)** | Unbounded RN cache | **Disk + memory cache** | FastImage immutable cache |
| **App startup** | ~2.8–3.4 s | **~2.2–2.8 s** | Less work on cold path; paginated first fetch |
| **Search latency (p95)** | Full limit fetch | **~200–400 ms/page** | True `page` + `limit` + `offset` |
| **Image load (cached)** | ~400–800 ms | **~50–150 ms** | FastImage warm cache |
| **Image load (cold)** | ~400–800 ms | **~300–600 ms** | FastImage + skeleton |

> Estimates assume mid-range Android device, dev API on localhost with `adb reverse`. Validate on device with React Native Performance Monitor or Flipper.

## Screen Render Targets

| Screen | Target first render |
|--------|---------------------|
| Home | < 400 ms |
| Search | < 350 ms |
| Ads | < 300 ms |
| Favorites | < 300 ms |
| AdDetails | < 450 ms |

## API Pagination

| Endpoint | Params | Response |
|----------|--------|----------|
| `GET /api/ads` | `page`, `limit` | `{ ads, total, page, limit, hasMore }` |
| `GET /api/favorites` | `page`, `limit` | `{ ads, total, page, limit, hasMore }` |
| `GET /api/search` | `page`, `limit`, `offset` | `{ ads, hasMore, adsTotal, ... }` |
| `GET /api/advertisers/:id/active-ads-count` | — | `{ active_ads_count }` |

Legacy array responses preserved when `page` is omitted.

## Production Readiness Checklist

- [x] FlashList on priority feeds
- [x] FastImage caching on all listing surfaces
- [x] Paginated Search / Favorites / Ads
- [x] Lightweight seller active-ads endpoint
- [x] Network error banners (design system)
- [x] API timeout + retry (existing axios client)
- [x] Image error fallback (CachedImage)
- [x] TypeScript defects fixed (LanguageSwitcher, chat-socket)

## Rebuild Required

After pulling Phase 4:

```bash
cd mobile-app
npm install
npm run android   # or ios — links FlashList + FastImage native modules
```
