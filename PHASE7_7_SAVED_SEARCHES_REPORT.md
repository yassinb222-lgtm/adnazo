# PHASE 7.7 — SAVED SEARCHES CORE

**Date:** 2026-08-17  
**Scope:** Save and reuse search queries. No alerts, email, push, AI recommendations, or background jobs.  
**Stop:** Subphase 7.8 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `savedSearchesCoreRoutes` before existing `searchRoutes`

Payments, billing, subscriptions, webhooks, security hardening, support tickets, notifications, reviews, verification, analytics, and dashboard files were not modified. Legacy `POST /api/search/save` and `GET /api/search/saved` were left unchanged.

## 2. Files Created

- `src/modules/search/saved-searches-core-routes.js`
- `test/phase7-7-saved-searches-tests.js`

## 3. Database Tables Added

`saved_searches` (created if missing; existing table is ALTERed for missing columns):

| Column | Notes |
|--------|--------|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT |
| `user_id` | INTEGER NOT NULL |
| `name` | TEXT (required at API layer) |
| `query` | TEXT NOT NULL |
| `filters_json` | TEXT, optional JSON |
| `created_at` | DATETIME DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME DEFAULT CURRENT_TIMESTAMP |

Indexes: `idx_saved_searches_user_id`, `idx_saved_searches_created_at`.

If a legacy `filters` column already exists, new rows write the same JSON into both `filters_json` and `filters`.

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/saved-searches` | Bearer | Create saved search; `{ id, message: "saved" }` |
| GET | `/api/saved-searches` | Bearer | Current user’s searches, newest first |
| DELETE | `/api/saved-searches/:id` | Bearer | Owner-only delete |

## 5. Security Rules

- All three routes require authentication (401 without a valid token)
- GET scoped with `WHERE user_id = ?` (caller id)
- DELETE uses `WHERE id = ? AND user_id = ?` (404 if not owner / missing)
- Parameterized SQL (no string-concatenated queries)
- Input validation: `name` and `query` required; max name 120, max query 500; `filters` accepted as object or JSON string
- Cap of 50 saved searches per user (400 when exceeded)

## 6. Tests Added

- `test/phase7-7-saved-searches-tests.js`

## 7. Pass/Fail Results

`node test/phase7-7-saved-searches-tests.js` → **8 passed, 0 failed**

1. Unauthenticated create blocked  
2. Authenticated create succeeds  
3. List returns only current user searches  
4. Owner delete succeeds  
5. Delete of another user search blocked  
6. Newest-first ordering works  
7. Filters stored correctly  
8. 50-search limit enforced  

## 8. Remaining Risks

- Legacy `/api/search/save` and `/api/search/saved` still exist and are not capped at 50; two APIs can write into the same table.
- `name` is required by the new API but the column is nullable at the DB layer (legacy rows may have empty names).
- There is no update/rename endpoint; changing a saved search requires delete + recreate.
- No alerts or notification wiring (by design).

## 9. Next Recommended Subphase

**Subphase 7.8** is not specified. Remaining original Phase 7 candidates: SEO (`sitemap.xml` / `robots.txt`) or infrastructure templates (`deployment/`, `docker/`, `nginx/`). Wait for the next command.

---

PHASE 7.7 COMPLETE. Stopped.
