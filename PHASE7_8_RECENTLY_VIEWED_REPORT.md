# PHASE 7.8 — RECENTLY VIEWED ADS CORE

**Date:** 2026-08-17  
**Scope:** Authenticated users can see ads they recently opened. No recommendations, AI, personalization, or anonymous tracking.  
**Stop:** Subphase 7.9 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `recentlyViewedCoreRoutes` before `adsRoutes`
- `src/modules/ads/ads-routes.js` — after a successful `GET /api/ads/:id`, record history for authenticated callers only

Payments, billing, subscriptions, webhooks, security hardening, support tickets, notifications, reviews, verification, analytics (`ad-analytics.js`), dashboard, and saved searches were not modified. Legacy `/api/discovery/recently-viewed` and `/api/recommendations/recently-viewed` were left unchanged.

## 2. Files Created

- `src/modules/ads/recently-viewed-core.js`
- `src/modules/ads/recently-viewed-core-routes.js`
- `test/phase7-8-recently-viewed-tests.js`

## 3. Database Tables Added

`recently_viewed_ads` (created if missing):

| Column | Notes |
|--------|--------|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT |
| `user_id` | INTEGER NOT NULL |
| `ad_id` | INTEGER NOT NULL |
| `viewed_at` | DATETIME DEFAULT CURRENT_TIMESTAMP |

Indexes:

- `idx_recently_viewed_ads_user_id`
- `idx_recently_viewed_ads_viewed_at`
- `idx_recently_viewed_ads_user_ad` UNIQUE `(user_id, ad_id)`

Separate from legacy `recently_viewed`.

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/recently-viewed` | Bearer | Current user’s viewed ads, newest first; `limit`/`offset` (default 20, max 100) |
| DELETE | `/api/recently-viewed/:adId` | Bearer | Owner-only remove one item |
| DELETE | `/api/recently-viewed` | Bearer | Clear current user’s history only |

Automatic write (not a new route): successful `GET /api/ads/:id` upserts history when a valid Bearer token is present.

## 5. History Logic

- Authenticated `GET /api/ads/:id` that returns 200 upserts `(user_id, ad_id)` and sets `viewed_at = CURRENT_TIMESTAMP`
- Reopening the same ad updates `viewed_at`; no duplicate row
- Anonymous / invalid-token fetches do not write history
- After each upsert, oldest rows beyond 1000 per user are deleted
- List joins `ads` for `id`, `title`, `status`, plus `viewed_at`

## 6. Security Rules

- List and delete routes require authentication (401)
- GET scoped with `WHERE r.user_id = ?`
- Single delete uses `WHERE ad_id = ? AND user_id = ?` (404 if not owner / missing)
- Clear-all uses `WHERE user_id = ?` only
- Parameterized SQL
- Pagination clamped: limit 1–100 (default 20), offset ≥ 0
- Invalid JWT on public ad GET is ignored (ad still returned; no history write)

## 7. Tests Added

- `test/phase7-8-recently-viewed-tests.js`

## 8. Pass/Fail Results

`node test/phase7-8-recently-viewed-tests.js` → **8 passed, 0 failed**

1. Unauthenticated access blocked  
2. Successful ad open creates history  
3. Reopening ad updates timestamp, not a duplicate row  
4. List returns only current user history  
5. Single delete works  
6. Clear-all works  
7. Newest-first ordering works  
8. 1000-item retention works  

## 9. Remaining Risks

- Failed or 404 ad fetches do not write history (by design).
- Deleted ads drop out of the list via INNER JOIN; orphan history rows remain until prune/delete.
- Legacy `recently_viewed` (discovery/recommendations) is a separate table and is not capped at 1000.
- `GET /api/ads/:id` still increments `ad_analytics` for everyone, including anonymous viewers; history recording is independent and auth-only.

## 10. Next Recommended Subphase

**Subphase 7.9** is not specified. Remaining original Phase 7 candidates: SEO (`sitemap.xml` / `robots.txt`) or infrastructure templates (`deployment/`, `docker/`, `nginx/`). Wait for the next command.

---

PHASE 7.8 COMPLETE. Stopped.
