# PHASE 7.21 — PUBLIC ADVERTISER STOREFRONT

**Date:** 2026-08-17  
**Stop:** Phase 7.22 was not started.

Public read-only storefront: advertiser summary, trust, ratings, followers, paginated active ads. No email; phone only if existing visibility flags allow.

`node test/phase7-21-storefront-tests.js` → **8 passed, 0 failed**

Maturity: **96 / 100**

---

## Files added

- `src/modules/advertisers/storefront-core-routes.js`
- `test/phase7-21-storefront-tests.js`
- `PHASE7_21_STOREFRONT_REPORT.md`

## Files modified

- `server.js` — require + mount `storefrontCoreRoutes`

Phases 7.1–7.20, payments, SEO, and D2 were not modified.

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/storefront/:advertiserId` | Public | advertiser, trust_score, average_rating, review_count, followers_count, active_ads_count, member_since |
| GET | `/api/storefront/:advertiserId/ads` | Public | `{ items, total, limit, offset, hasMore }` — active ads only |

## Remaining debt

- HTML storefront page is API-only (no dedicated public HTML template).
- Inactive ads that later become active are not cached; listing is live SQL.
- Phone still omitted unless 7.14 visibility flags are set.

---

PHASE 7.21 COMPLETE. Stopped.
