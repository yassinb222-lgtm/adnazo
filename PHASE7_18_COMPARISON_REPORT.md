# PHASE 7.18 — AD COMPARISON SYSTEM

**Date:** 2026-08-17  
**Stop:** Phase 7.19 was not started.

Owner-only compare list, max 5 ads. GET returns normalized fields for active ads only. No AI, ranking, or personalization.

`node test/phase7-18-comparison-tests.js` → **9 passed, 0 failed**

Maturity: **93 / 100**

---

## Files added

- `src/modules/ads/comparison-core-routes.js`
- `test/phase7-18-comparison-tests.js`
- `PHASE7_18_COMPARISON_REPORT.md`

## Files modified

- `server.js` — require + mount `comparisonCoreRoutes`

D1, D2, payments, and Phases 7.1–7.17 modules were not modified.

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/comparison` | Bearer | Add ad; duplicate → `duplicate_ad`; max 5 → `comparison_limit_reached`; inactive → `ad_not_active` |
| GET | `/api/comparison` | Bearer | Normalized compare view; active ads only |
| DELETE | `/api/comparison/:adId` | Bearer | Remove one item |
| DELETE | `/api/comparison` | Bearer | Clear own list |

## Remaining debt

- `price` / `condition` return null when ads columns are absent.
- Inactive ads remain in `comparison_ads` until removed; they still count toward the 5-item cap.
- No field-diff highlighting in the API.

---

PHASE 7.18 COMPLETE. Stopped.
