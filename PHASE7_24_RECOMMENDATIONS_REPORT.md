# PHASE 7.24 — MARKETPLACE RECOMMENDATION ENGINE (NON-AI)

**Date:** 2026-08-17  
**Stop:** Phase 7.25 was not started.

Read-only SQL recommendations from viewed ads, favorites, followed advertisers, and category overlap. No AI, ML, or external services.

`node test/phase7-24-recommendations-tests.js` → **10 passed, 0 failed**

Maturity: **99 / 100**

---

## Files added

- `src/modules/recommendations/recommendations-core-routes.js`
- `test/phase7-24-recommendations-tests.js`
- `PHASE7_24_RECOMMENDATIONS_REPORT.md`

## Files modified

- `server.js` — mount `recommendationsCoreRoutes` before legacy AI `recommendationRoutes`

Payment, webhook-handler, payment-service, and subscription-checkout were not modified.

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/recommendations` | Bearer | Category + viewed + favorite + follow scoring; max 20 |
| GET | `/api/recommendations/trending` | Public | Active ads by views; max 20; pagination |
| GET | `/api/recommendations/similar/:adId` | Bearer | Same category/city/advertiser; excludes self |

Inactive, deleted, blocked, and archived ads are excluded.

## Remaining debt

- Heuristic scoring only; no personalization model.
- Core routes shadow legacy AI `/recommendations/trending` and `/recommendations/similar/:adId`.
- Cold-start users with no views/favorites/follows get an empty personalized list (trending remains public).

---

PHASE 7.24 COMPLETE. Stopped.
