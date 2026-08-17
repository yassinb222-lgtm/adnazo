# PHASE 7.3 — REVIEWS CORE

**Date:** 2026-08-17  
**Scope:** Seller reviews create/list only. No likes, helpful votes, moderation, editing, or reporting.  
**Stop:** Waiting for next command. Subphase 7.4 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `reviewsCoreRoutes` **before** `trustReviewsRoutes` so `POST /api/reviews` and `GET /api/reviews/:sellerId` hit 7.3

## 2. Files Created

- `src/modules/reviews/reviews-core-routes.js`
- `test/phase7-3-reviews-tests.js`

Support tickets, notifications, payments, billing, subscriptions, webhooks, and security-hardening files were not modified.

## 3. Database Tables Added

`CREATE TABLE IF NOT EXISTS reviews` with 7.3 columns. On the existing live `reviews` table (already present), additive columns/indexes only:

| Column | Type |
|--------|------|
| id | INTEGER PK |
| seller_id | INTEGER |
| reviewer_id | INTEGER |
| rating | INTEGER |
| review_text | TEXT |
| created_at | DATETIME |

Indexes: `idx_reviews_seller_id`, `idx_reviews_reviewer_id`, `idx_reviews_created_at`

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/reviews` | Bearer | Create review; `reviewer_id = req.user.id` |
| GET | `/api/reviews/:sellerId` | Public | Reviews + `average_rating` + `review_count`; `limit`/`offset` (default 20, max 100) |

## 5. Security Rules

- Create requires authentication (401)
- `reviewer_id` taken from the JWT, not the client body
- Self-review (`seller_id === req.user.id`) → 403
- Rating must be an integer 1–5
- `review_text` required (trimmed)
- Parameterized SQL only
- Pagination clamped to 1–100

## 6. Tests Added

- `test/phase7-3-reviews-tests.js`

## 7. Pass/Fail Results

`node test/phase7-3-reviews-tests.js` → **8 passed, 0 failed**

1. Unauthenticated create blocked  
2. Valid review created  
3. Self-review blocked  
4. Invalid rating rejected  
5. Seller reviews returned  
6. Average rating correct (5 and 3 → 4)  
7. Review count correct  
8. Pagination works  

## 8. Remaining Risks

- Legacy `POST /api/reviews` handlers (`review-routes`, `trust-reviews-routes`) are shadowed by 7.3. Clients sending `target_user_id` instead of `seller_id` will get 400.
- Pre-7.3 rows without `seller_id` do not appear in `GET /api/reviews/:sellerId`.
- Duplicate reviews by the same reviewer are allowed (no unique constraint; not in spec).
- No edit/delete/moderation (by spec).

## 9. Next Recommended Subphase

**Subphase 7.4 — Verification Core** (`verification_requests` table, `POST /api/verification/request`, `GET /api/verification/status`). No document uploads. No admin approval flow.

---

PHASE 7.3 COMPLETE. Stopped.
