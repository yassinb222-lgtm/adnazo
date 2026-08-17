# PHASE 7.17 — MARKETPLACE COLLECTIONS & USER LISTS

**Date:** 2026-08-17  
**Stop:** Phase 7.18 was not started.

Owner-only named collections of ads. No sharing, no public lists, no AI, no recommendations.

`node test/phase7-17-collections-tests.js` → **10 passed, 0 failed**

Maturity: **92 / 100**

---

## 1. Files added

- `src/modules/collections/collections-core-routes.js`
- `test/phase7-17-collections-tests.js`
- `PHASE7_17_COLLECTIONS_REPORT.md`

## 2. Files modified

- `server.js` — require + mount `collectionsCoreRoutes`

D1, D2, financial/payment, subscription, webhook, and Phases 7.1–7.16 modules were not modified.

## 3. Tables

**collections** — `id`, `user_id`, `name`, `created_at`, `updated_at`  
**collection_ads** — `id`, `collection_id`, `ad_id`, `created_at`, `UNIQUE(collection_id, ad_id)`

Limits: 100 collections/user, 500 ads/collection.

## 4. Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/collections` | Bearer | Create; max 100 → `collection_limit_reached` |
| GET | `/api/collections` | Bearer | Owner list, newest first |
| GET | `/api/collections/:id` | Bearer | Collection + ads + count; owner only |
| PATCH | `/api/collections/:id` | Bearer | Rename; owner only |
| DELETE | `/api/collections/:id` | Bearer | Delete collection and mappings; owner only |
| POST | `/api/collections/:id/ads` | Bearer | Add ad; duplicate → `duplicate_ad`; max 500 → `ad_limit_reached` |
| DELETE | `/api/collections/:id/ads/:adId` | Bearer | Remove ad; owner only |

`user_id` is taken from the JWT only. Missing collection → 404. Non-owner → 403.

## 5. Tests added

`test/phase7-17-collections-tests.js` (10): unauth blocked, create, list, rename, add ad, duplicate blocked, remove ad, non-owner 403, owner delete + mapping cleanup, 100-collection limit.

## 6. Remaining debt

- No sharing, public collections, or collaborative lists (by design).
- Ads-per-collection cap (500) is enforced in code but not covered by a dedicated test.
- Deleted ads may leave `collection_ads` rows until the owner removes them.
- No collection cover image or sort order.

## 7. Next

Wait for Phase 7.18. Do not start it.

---

PHASE 7.17 COMPLETE. Stopped.
