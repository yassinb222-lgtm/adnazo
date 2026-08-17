# PHASE 7.5 — FAVORITES ANALYTICS CORE

**Date:** 2026-08-17  
**Scope:** Per-ad view/favorite counters + public stats. No recommendations, AI ranking, trending, jobs, or Redis.  
**Stop:** Waiting for next command. Subphase 7.6 was not started.

---

## 1. Files Modified

- `src/modules/ads/ads-routes.js` — `GET /api/ads/:id/stats`; increment `view_count` on successful `GET /api/ads/:id`
- `src/modules/favorites/favorites-routes.js` — increment on add, decrement on remove

## 2. Files Created

- `src/modules/ads/ad-analytics.js`
- `test/phase7-5-analytics-tests.js`

Support tickets, notifications, reviews, verification, payments, billing, subscriptions, webhooks, and security-hardening files were not modified.

## 3. Database Tables Added

`CREATE TABLE IF NOT EXISTS ad_analytics`

| Column | Type |
|--------|------|
| ad_id | INTEGER PRIMARY KEY (one row per ad) |
| view_count | INTEGER NOT NULL DEFAULT 0 |
| favorite_count | INTEGER NOT NULL DEFAULT 0 |
| updated_at | DATETIME |

Index: `idx_ad_analytics_ad_id`

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/ads/:id/stats` | Public, read-only | `{ ad_id, view_count, favorite_count }` |

Existing: `GET /api/ads/:id`, `POST /api/favorites`, `DELETE /api/favorites/:adId`

## 5. Analytics Logic

- Successful `GET /api/ads/:id` (active, non-archived) → `view_count += 1` (upsert)
- Favorite insert (not “already favorited”) → `favorite_count += 1`
- Favorite delete (row actually removed) → `favorite_count = max(count - 1, 0)`
- Stats does not mutate counts
- Parameterized SQL / bound upserts only

## 6. Tests Added

- `test/phase7-5-analytics-tests.js`

## 7. Pass/Fail Results

`node test/phase7-5-analytics-tests.js` → **8 passed, 0 failed**

1. Analytics row created automatically  
2. View count increments  
3. Favorite count increments  
4. Favorite count decrements  
5. Favorite count never below zero  
6. Stats endpoint correct  
7. Repeated views accumulate  
8. Analytics isolated per ad  

## 8. Remaining Risks

- 404 ad GETs do not create/increment rows (intentional).
- Duplicate favorite POST does not increment (already-favorited).
- Failed favorite delete (404) does not decrement.
- Listing ads (`GET /api/ads`) does not count as a view.
- No Redis/job backfill of historical views/favorites.

## 9. Next Recommended Subphase

**Subphase 7.6 — SEO Core** (`sitemap.xml`, `robots.txt`, canonical URLs). No advanced structured data.

---

PHASE 7.5 COMPLETE. Stopped.
