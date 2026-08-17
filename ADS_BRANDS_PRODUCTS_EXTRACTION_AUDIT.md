# ADS / BRANDS / PRODUCTS EXTRACTION AUDIT

**Phase:** 8.17 Part B — Ads/Brands/Products Extraction Audit
**Date:** 2026-08-10
**Scope:** Inventory every remaining Ads, Brands, and Products route in server.js; map dependencies; classify extraction readiness; estimate removable lines.

---

## 1. Ads Route Inventory (remaining in server.js)

| # | Route | Method | Auth | Depends On |
|---|-------|--------|------|------------|
| A1 | `/api/ads` | POST | public | `recordAdVersion`, `notifyNewAdvertisement` |
| A2 | `/api/my-ads` | GET | auth | `pool` |
| A3 | `/api/create-ad` | POST | auth | `checkAdLimit` (shared), `recordAdVersion` |
| A4 | `/api/update-ad/:id` | PUT | auth | `recordAdVersion` |
| A5 | `/api/delete-ad/:id` | DELETE | auth | `pool` |
| A6 | `/api/advertiser/ads/create` | POST | auth | multer, `recordAdVersion` |
| A7 | `/api/advertiser/ads/:id/publish` | POST | auth | `recordAdVersion` |
| A8 | `/api/advertiser/ads/:id/autosave` | PUT | auth | multer, `recordAdVersion` |
| A9 | `/api/advertiser/ads` | POST | auth | multer, `recordAdVersion` |
| A10 | `/api/advertiser/ads/:id` | PUT | auth | multer, `recordAdVersion` |
| A11 | `/api/advertiser/ads/:id/archive` | PATCH | auth | `recordAdVersion` |
| A12 | `/api/advertiser/ads/:id/duplicate` | POST | auth | `recordAdVersion` |
| A13 | `/api/advertiser/ads/:id` | DELETE | auth | `pool` |
| A14 | `/api/ads/:id/feature` | POST | auth | `getUserSubscription` (shared) |
| A15 | `/api/ads/:id/unfeature` | POST | auth | `pool` |

**Ads route count: 15**

**Note:** Many of these paths may duplicate the already-extracted `src/modules/ads/ads-routes.js` module (Phase 8.5). Verify which are shadowed before extraction.

---

## 2. Brands Route Inventory

| # | Route | Method | Auth | Depends On |
|---|-------|--------|------|------------|
| B1 | `/api/brands` | GET | public | `pool` |
| B2 | `/api/brands/:id` | GET | public | `pool` |
| B3 | `/api/brands` | POST | auth | `subMiddleware.checkBrandLimit` |
| B4 | `/api/brands/:id` | PUT | auth | `pool` |
| B5 | `/api/brands/:id` | DELETE | auth | `pool` |
| B6 | `/api/brands/:id/ads` | GET | public | `pool` |
| B7 | `/api/brands/:id/stats` | GET | public | `pool` |
| B8 | `/api/brands/:id/categories` | GET | public | `pool` |
| B9 | `/api/brands/:id/follow` | POST | auth | `pool`, `createNotification` |
| B10 | `/api/brands/:id/follow` | DELETE | auth | `pool` |
| B11 | `/api/brands/:id/follow/status` | GET | auth | `pool` |
| B12 | `/api/my/brands` | GET | auth | `pool` |
| B13 | `/api/brands/verified` | GET | public | `pool` |

**Brands route count: 13**

---

## 3. Products Route Inventory

| # | Route | Method | Auth | Depends On |
|---|-------|--------|------|------------|
| P1 | `/api/products` | GET | public | `pool` |
| P2 | `/api/products/search` | GET | public | `pool` |
| P3 | `/api/products/:id` | GET | public | `pool` |
| P4 | `/api/products` | POST | auth | `subMiddleware.checkProductLimit` |
| P5 | `/api/products/:id` | PUT | auth | `pool` |
| P6 | `/api/products/:id` | DELETE | auth | `pool` |
| P7 | `/api/brands/:id/products` | GET | public | `pool` |
| P8 | `/api/products/:id/view` | POST | public | `pool` |
| P9 | `/api/products/:id/favorite` | POST | auth | `pool` |
| P10 | `/api/products/:id/favorite/status` | GET | auth | `pool` |
| P11 | `/api/products/favorites` | GET | auth | `pool` |
| P12 | `/api/products/:id/reviews` | GET | public | `pool` (marketplace section) |

**Products route count: 12**

---

## 4. Dependency Map

```
server.js
├── Ads (15 routes)
│   ├── recordAdVersion (adHistoryRoutes) — SHARED
│   ├── checkAdLimit (subscription-helpers) — SHARED
│   ├── getUserSubscription (subscription-helpers) — SHARED
│   ├── notifyNewAdvertisement (in-file helper) — Ads-only
│   ├── pool (db.js) — GLOBAL
│   └── multer (upload) — GLOBAL
├── Brands (13 routes)
│   ├── subMiddleware.checkBrandLimit — EXTERNAL
│   ├── createNotification (in-file helper) — SHARED
│   └── pool — GLOBAL
└── Products (12 routes)
    ├── subMiddleware.checkProductLimit — EXTERNAL
    ├── pool — GLOBAL
    └── reviews (marketplace section) — CROSS-DOMAIN
```

---

## 5. Shared Helpers

| Helper | Used By | Location |
|--------|---------|----------|
| `recordAdVersion` | Ads A1, A3, A4, A6-A12 | adHistoryRoutes (extracted) |
| `checkAdLimit` | Ads A3 | subscription-helpers (extracted) |
| `getUserSubscription` | Ads A14 | subscription-helpers (extracted) |
| `createNotification` | Brands B9, Ads A1 (notifyNewAdvertisement) | server.js in-file |

---

## 6. Duplicate Queries

| Query | Used In | Note |
|-------|---------|------|
| `SELECT * FROM ads WHERE advertiser_id = $1` | A2 (my-ads), A3-related, A13 | Duplicated |
| `SELECT * FROM brands WHERE id = $1` | B2, B6, B7, B8, P7 | Repeated 5x |
| `SELECT * FROM products WHERE id = $1` | P3, P8, P9, P10 | Repeated 4x |
| `SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2` | A6, A7, A8, A10, A11, A12, A13 | Repeated 7x |

---

## 7. Extraction Blockers

| Blocker | Affects | Severity |
|---------|---------|----------|
| `createNotification` and `notifyNewAdvertisement` are in-file server.js helpers | Ads | MEDIUM — must be extracted/imported |
| `subMiddleware` (checkBrandLimit/checkProductLimit) is an external dependency | Brands, Products | LOW — already a module |
| `recordAdVersion` (adHistoryRoutes) must be passed/imported | Ads | LOW — already extracted |
| Routes A1-A15 overlap with already-extracted `ads-routes.js` module (Phase 8.5) | Ads | HIGH — must verify which are shadowed |
| P12 (products/:id/reviews) is in the marketplace section | Products | MEDIUM — cross-domain |

---

## 8. Route Classification

| Route | Readiness | Justification |
|-------|-----------|---------------|
| A1-A13 (Ads CRUD/advertiser) | **PARTIALLY READY** | Most use shared helpers (already extracted). Some may already be shadowed by `src/modules/ads/ads-routes.js`. |
| A14-A15 (feature/unfeature) | **BLOCKED** | Featured-ads dual-storage not consolidated (Phase 8.15 planned). |
| B1-B13 (Brands) | **READY** | Self-contained, uses pool + createNotification. Extract module directly. |
| P1-P11 (Products) | **READY** | Self-contained, uses pool + subMiddleware. Extract module directly. |
| P12 (products/:id/reviews) | **PARTIALLY READY** | Cross-domain (marketplace reviews section). |

---

## 9. Estimated Removable Lines

| Domain | Routes | Estimated Lines |
|--------|--------|----------------|
| Ads (A1-A13, minus shadowed) | ~13 | ~250 |
| Brands (B1-B13) | 13 | ~200 |
| Products (P1-P12) | 12 | ~180 |
| **Total removable** | **~38** | **~630 lines** |

**After Phase 8.16 (~320 lines removed to ~6,180), extracting Ads/Brands/Products could reduce server.js by another ~630 lines to ~5,550.**

---

## 10. Extraction Roadmap

1. **Phase 8.17**: Execute shadowed-route removal (25 routes, ~320 lines) → server.js ~6,180.
2. **Phase 8.18**: Extract Brands module (`/api/brands/*`, 13 routes, ~200 lines).
3. **Phase 8.18**: Extract Products module (`/api/products/*`, 12 routes, ~180 lines).
4. **Phase 8.19**: Extract remaining Ads routes (A1-A13, ~250 lines) — resolve shadowing with `ads-routes.js` first.
5. **Phase 8.20**: Consolidate Featured Ads (A14-A15) — unblocks Ads extraction.
6. **Phase 8.20+**: Extract `createNotification`/`notifyNewAdvertisement` helpers to shared utils.

**Target: server.js reduced to ~5,550 lines after all extractions.**

---

*Audit only. No code changes were made.*