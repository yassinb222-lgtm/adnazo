# PHASE 7.9 — ADVERTISER FOLLOW SYSTEM CORE

**Date:** 2026-08-17  
**Scope:** Follow / unfollow advertisers and list follows. No notifications, recommendation engine, feed ranking, or AI.  
**Stop:** Subphase 7.10 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `followCoreRoutes` before `adsRoutes` (and therefore before legacy `socialRoutes`)

Payments, billing, subscriptions, webhooks, security hardening, support tickets, notifications, reviews, verification, analytics, dashboard, saved searches, and recently viewed were not modified. Legacy `POST /api/follow` and `GET /api/following` in `social-routes.js` were left unchanged; the new `GET /api/following` is mounted first.

## 2. Files Created

- `src/modules/advertisers/follow-core-routes.js`
- `test/phase7-9-follow-system-tests.js`

## 3. Database Tables Added

`advertiser_followers` (created if missing):

| Column | Notes |
|--------|--------|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT |
| `user_id` | INTEGER NOT NULL |
| `advertiser_id` | INTEGER NOT NULL |
| `created_at` | DATETIME DEFAULT CURRENT_TIMESTAMP |

Indexes:

- `idx_advertiser_followers_user_id`
- `idx_advertiser_followers_advertiser_id`
- `idx_advertiser_followers_user_advertiser` UNIQUE `(user_id, advertiser_id)`

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/advertisers/:id/follow` | Bearer | Follow advertiser; `{ message: "followed" }` |
| DELETE | `/api/advertisers/:id/follow` | Bearer | Unfollow; `{ message: "unfollowed" }` |
| GET | `/api/following` | Bearer | Current user’s followed advertisers, newest first; `limit`/`offset` (default 20, max 100) |
| GET | `/api/advertisers/:id/followers-count` | Public | `{ advertiser_id, followers_count }` |

## 5. Follow Logic

- Advertiser must exist (`advertisers` row, or a user who is an advertiser/seller/admin or has ads)
- Duplicate follow returns `{ message: "followed" }` without a second row (`ON CONFLICT DO NOTHING`)
- Unfollow deletes the caller’s row only and always returns `{ message: "unfollowed" }`
- Cap of 5000 follows per user → `400 { "error": "follow_limit_reached" }` (not applied to an already-followed advertiser)
- List joins `advertisers` / `users` for `company_name`

## 6. Security Rules

- Follow, unfollow, and list require authentication (401)
- List scoped with `WHERE f.user_id = ?`
- Unfollow uses `WHERE user_id = ? AND advertiser_id = ?`
- Followers count is public and does not expose follower identities
- Parameterized SQL
- Pagination clamped: limit 1–100 (default 20), offset ≥ 0

## 7. Tests Added

- `test/phase7-9-follow-system-tests.js`

## 8. Pass/Fail Results

`node test/phase7-9-follow-system-tests.js` → **8 passed, 0 failed**

1. Unauthenticated follow blocked  
2. Authenticated follow succeeds  
3. Duplicate follow does not create duplicate row  
4. Unfollow succeeds  
5. Following list returns only current user follows  
6. Followers count correct  
7. Pagination works  
8. Follow limit enforced  

## 9. Remaining Risks

- Legacy unified `followers` table (`/api/follow` with `entity_type`) is separate; counts on `/api/advertisers/:id/followers-count` only include `advertiser_followers`.
- `GET /api/following` now returns advertiser follows from `advertiser_followers`, not brand/product follows from the legacy social module.
- Followers-count for an unknown advertiser returns `0` rather than 404.
- No notifications are sent on follow (by design).

## 10. Next Recommended Subphase

**Subphase 7.10** is not specified. Remaining original Phase 7 candidates: SEO (`sitemap.xml` / `robots.txt`) or infrastructure templates (`deployment/`, `docker/`, `nginx/`). Wait for the next command.

---

PHASE 7.9 COMPLETE. Stopped.
