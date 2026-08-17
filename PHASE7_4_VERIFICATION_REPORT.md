# PHASE 7.4 — VERIFICATION CORE

**Date:** 2026-08-17  
**Scope:** Advertiser verification request + status only. No document uploads, admin approval, KYC, OCR, or external integrations.  
**Stop:** Waiting for next command. Subphase 7.5 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `verificationCoreRoutes` **before** `verificationGen2Routes` so `/api/verification/request` and `/api/verification/status` hit 7.4

## 2. Files Created

- `src/modules/verification/verification-core-routes.js`
- `test/phase7-4-verification-tests.js`

Support tickets, notifications, reviews, payments, billing, subscriptions, webhooks, security hardening, and verification upload routers were not modified.

## 3. Database Tables Added

`CREATE TABLE IF NOT EXISTS verification_requests`. On the existing live table, additive columns/indexes only:

| Column | Type |
|--------|------|
| id | INTEGER PK |
| user_id | INTEGER |
| verification_type | TEXT |
| status | TEXT default `pending` |
| submitted_at | DATETIME |
| updated_at | DATETIME |

Indexes: `idx_verification_requests_user_id`, `idx_verification_requests_status`, `idx_verification_requests_submitted_at`

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/verification/request` | Bearer | Create pending request; one pending per user |
| GET | `/api/verification/status` | Bearer | Latest own request, or `{ "status": "none" }` |

Allowed `verification_type`: `seller`, `business`, `agency`.

## 5. Security Rules

- Both routes require authentication (401)
- `user_id` taken from the JWT
- Status query is `WHERE user_id = req.user.id` (no other-user access)
- Second pending request → 409
- Invalid type → 400
- Parameterized SQL only

## 6. Tests Added

- `test/phase7-4-verification-tests.js`

## 7. Pass/Fail Results

`node test/phase7-4-verification-tests.js` → **7 passed, 0 failed**

1. Unauthenticated request blocked  
2. Valid request created  
3. Duplicate pending rejected  
4. Invalid type rejected  
5. Status returns current request  
6. Status returns `none` when empty  
7. User cannot see another user’s request  

## 8. Remaining Risks

- Legacy Gen2 `POST /api/verification/request` is shadowed. Types are now the 7.4 allowlist, not `verification_types`.
- Pre-7.4 rows keyed only by `advertiser_id` (null `user_id`) do not appear in status.
- No document upload or admin approve/reject (by spec). Status stays `pending` until a later subphase.
- Duplicate check is per user, not per type (matches spec).

## 9. Next Recommended Subphase

**Subphase 7.5 — Analytics Core** (`analytics_events` table, `GET /api/analytics/dashboard`). No exports, charts, or monthly aggregations.

---

PHASE 7.4 COMPLETE. Stopped.
