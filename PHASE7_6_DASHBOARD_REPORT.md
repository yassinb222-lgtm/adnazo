# PHASE 7.6 — ADVERTISER DASHBOARD CORE

**Date:** 2026-08-17  
**Scope:** Advertiser overview + paginated own-ads list. No charts, exports, AI, notifications, or recommendations.  
**Stop:** Waiting for next command. Subphase 7.7 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `dashboardCoreRoutes` before existing `dashboardRoutes`

## 2. Files Created

- `src/modules/dashboard/dashboard-core-routes.js`
- `test/phase7-6-dashboard-tests.js`

Analytics counter modules, support, notifications, reviews, verification, payments, billing, subscriptions, webhooks, and security-hardening files were not modified. Existing `GET /api/advertiser/dashboard` was left unchanged.

## 3. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/dashboard/overview` | Bearer | Aggregated counts + view/favorite totals for owned ads (all ads if DB admin) |
| GET | `/api/dashboard/ads` | Bearer | Paginated owned ads, newest first (`limit`/`offset`, default 20, max 100) |

## 4. Dashboard Metrics

From `ads` + `LEFT JOIN ad_analytics`:

- `total_ads`
- `active_ads` (`status = 'active'`)
- `pending_ads` (`pending`, `pending_review`, `draft`)
- `sold_ads` (`status = 'sold'`)
- `total_views` / `total_favorites` (SUM of `ad_analytics`)
- Per ad: `id`, `title`, `status`, `view_count`, `favorite_count`, `created_at`

## 5. Security Rules

- Both routes require authentication (401)
- Non-admin: `WHERE ads.advertiser_id = req.user.id`
- Admin: `isCurrentAdmin()` DB role override, no owner filter
- Parameterized SQL
- Pagination clamped to 1–100

## 6. Tests Added

- `test/phase7-6-dashboard-tests.js`

## 7. Pass/Fail Results

`node test/phase7-6-dashboard-tests.js` → **8 passed, 0 failed**

1. Unauthenticated dashboard blocked  
2. Overview is current-user totals  
3. Ads list is owned ads only  
4. Pagination works  
5. Totals match `ad_analytics`  
6. Admin override works  
7. Other users’ ads ignored  
8. Newest-first ordering works  

## 8. Remaining Risks

- Ads with no `ad_analytics` row contribute 0 views/favorites (LEFT JOIN).
- `sold` / `pending` depend on `ads.status` values; other statuses are counted only in `total_ads`.
- Admin overview/list covers the whole `ads` table (can be large). Pagination applies to the list only.
- Legacy `/api/advertiser/dashboard` still uses in-memory chart payloads and `ads.views` columns, not `ad_analytics`.

## 9. Next Recommended Subphase

**Subphase 7.7 — Infrastructure Preparation** (`deployment/`, `docker/`, `nginx/` templates only). No full deployment.

---

PHASE 7.6 COMPLETE. Stopped.
