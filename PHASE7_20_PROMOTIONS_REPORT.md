# PHASE 7.20 — AD PROMOTION SYSTEM

**Date:** 2026-08-17  
**Stop:** Phase 7.21 was not started.

Lightweight own-ad promotions on `ad_promotions`. Default 7-day expiry. Status computed at read time (`active` / `expired`). No billing, cron, or payment files.

`node test/phase7-20-promotions-tests.js` → **10 passed, 0 failed**

Maturity: **95 / 100**

---

## Files added

- `src/modules/promotions/promotions-core-routes.js`
- `test/phase7-20-promotions-tests.js`
- `PHASE7_20_PROMOTIONS_REPORT.md`

## Files modified

- `server.js` — require + mount `promotionsCoreRoutes` (does not replace `/api/promotions/purchase`)

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/promotions` | Bearer | Promote own ad; max 10 active → `promotion_limit_reached` |
| GET | `/api/promotions` | Bearer | Own list; `active` excludes expired |
| DELETE | `/api/promotions/:id` | Bearer | Owner only |

## Remaining debt

- No payment, ranking boost, or homepage placement (by design).
- Expired rows stay until deleted; status is computed on read, not by cron.
- Existing paid `/api/promotions/purchase` is unchanged and separate.

---

PHASE 7.20 COMPLETE. Stopped.
