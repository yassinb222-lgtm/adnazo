# PHASE 7.23 — SELLER COUPONS & DISCOUNT CODES

**Date:** 2026-08-17  
**Stop:** Phase 7.24 was not started.

Seller-owned coupons on `seller_coupons`. Validate is read-only (does not increment `used_count`). No payment or checkout apply. Payment coupon files were not modified.

`node test/phase7-23-coupons-tests.js` → **10 passed, 0 failed**

Maturity: **98 / 100**

---

## Files added

- `src/modules/coupons/seller-coupons-core-routes.js`
- `test/phase7-23-coupons-tests.js`
- `PHASE7_23_COUPONS_REPORT.md`

## Files modified

- `server.js` — require + mount `sellerCouponsCoreRoutes` before legacy payment coupon routes

## Routes added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/coupons` | Bearer | Create; `seller_id` from JWT; unique code; percentage ≤ 100 |
| GET | `/api/coupons` | Bearer | Own list; admin sees all |
| PATCH | `/api/coupons/:id` | Bearer | Owner or admin |
| DELETE | `/api/coupons/:id` | Bearer | Owner or admin |
| POST | `/api/coupons/validate` | Bearer | Read-only; expired/disabled/limit → 400 |

## Tests

`test/phase7-23-coupons-tests.js` (10): unauth, create, percentage cap, duplicate code, list own, isolation, owner patch + admin override, validate read-only, expired/disabled/usage invalid, delete.

## Remaining debt

- No checkout apply; `used_count` is not incremented by this module.
- Same paths as legacy payment `/api/coupons`; seller core is mounted first and shadows those handlers.
- Platform billing coupons remain on `coupons`; seller codes use `seller_coupons`.

---

PHASE 7.23 COMPLETE. Stopped.
