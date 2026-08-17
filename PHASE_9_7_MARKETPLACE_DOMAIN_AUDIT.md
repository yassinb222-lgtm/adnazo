# PHASE 9.7 — Marketplace Domain Audit

**Status:** AUDIT ONLY — No code, route, database, migration, or schema changes made.
**Date:** 2026-08-10
**Scope:** Determine Marketplace extraction readiness, duplication, dependencies, security risks, and optimal extraction strategy.

---

## 1. ROUTE INVENTORY (Marketplace routes in server.js)

| Method | Path | Middleware | Service Owner | Type |
|--------|------|-----------|---------------|------|
| POST | `/api/cart` | auth | marketplace-service | Marketplace Core |
| GET | `/api/cart` | auth | marketplace-service | Marketplace Core |
| POST | `/api/orders` | auth | marketplace-service | Orders |
| GET | `/api/orders` | auth | marketplace-service | Orders |
| GET | `/api/orders/:id` | auth | marketplace-service | Orders |
| POST | `/api/refunds` | auth | marketplace-service | Transactions |
| GET | `/api/admin/marketplace` | auth+admin | marketplace-service | Analytics |
| GET | `/api/marketplace/shipping-methods` | - | marketplace-service | Shipping |
| POST | `/api/marketplace/addresses` | auth | marketplace-service | Shipping |
| GET | `/api/marketplace/addresses` | auth | marketplace-service | Shipping |
| POST | `/api/marketplace/vendor-stores` | auth | marketplace-service | Seller Tools |
| GET | `/api/marketplace/vendor-stores` | auth | marketplace-service | Seller Tools |
| POST | `/api/marketplace/variants` | auth | marketplace-service | Seller Tools |
| GET | `/api/marketplace/variants/:productId` | - | marketplace-service | Seller Tools |
| POST | `/api/marketplace/inventory` | auth | marketplace-service | Seller Tools |
| GET | `/api/marketplace/inventory/:productId` | - | marketplace-service | Seller Tools |
| POST | `/api/marketplace/returns` | auth | marketplace-service | Disputes |
| POST | `/api/marketplace/orders/:id/status` | auth | marketplace-service | Orders |
| GET | `/api/marketplace/vendor/analytics` | auth | marketplace-service | Analytics |
| POST | `/api/wishlist` | auth | marketplace-service | Marketplace Core |
| GET | `/api/wishlist` | auth | marketplace-service | Marketplace Core |
| POST | `/api/reviews` (product) | auth | marketplace-service | Marketplace Core |
| GET | `/api/products/:id/reviews` | - | marketplace-service | Marketplace Core |

**Total: ~23 marketplace routes in server.js.**

## 2. SERVICE INVENTORY

| Service | File | Status | Notes |
|---------|------|--------|-------|
| marketplace-service | marketplace-service.js | **ACTIVE** | Cart/Orders/Shipping/Vendor |
| marketplace-moderation | marketplace-moderation.js | **ACTIVE** | Reports (duplicate of module) |
| enterprise-payment-service | enterprise-payment-service.js | **ACTIVE** | Refunds (extracted to payment) |

**No deprecated/dead marketplace services.**

## 3. DATABASE INVENTORY

| Table | Purpose | Status |
|-------|---------|--------|
| cart_items | Cart | **ACTIVE** |
| orders | Orders | **ACTIVE** |
| order_items | Order items | **ACTIVE** |
| order_status_history | Order tracking | **PARTIALLY_USED** |
| addresses | Shipping addresses | **ACTIVE** |
| shipping_methods | Shipping methods | **ACTIVE** |
| vendor_stores | Vendor stores | **ACTIVE** |
| product_variants | Product variants | **ACTIVE** |
| inventory | Inventory | **ACTIVE** |
| returns | Returns | **PARTIALLY_USED** |
| refunds | Refunds | **ACTIVE** (payment) |
| wishlist | Wishlist | **ACTIVE** |
| reviews | Reviews | **ACTIVE** (trust) |

## 4. DEPENDENCY GRAPH

```
Marketplace ←→ Payments (HIGH) — refunds, transactions
Marketplace ←→ Wallet (HIGH) — vendor payouts
Marketplace ←→ Orders (HIGH) — order lifecycle
Marketplace ←→ Shipping (MEDIUM) — shipping methods
Marketplace ←→ Verification (MEDIUM) — vendor verification
Marketplace ←→ Trust (MEDIUM) — reviews, ratings
Marketplace ←→ Moderation (MEDIUM) — reports
Marketplace ←→ Ads (MEDIUM) — product ads
```

**Coupling: Marketplace ↔ Payments = HIGH, Marketplace ↔ Orders = HIGH, others MEDIUM.**

## 5. DUPLICATE LOGIC AUDIT

| Duplicate | Location 1 | Location 2 | Impact |
|-----------|-----------|-----------|--------|
| `/api/refunds` | server.js (marketplace) | payment module (enterprise) | **MEDIUM** |
| `/api/reviews` (product) | server.js (marketplace) | trust module (advertiser) | **MEDIUM** |
| marketplace-moderation | marketplace-moderation.js | moderation module | **MEDIUM** |

## 6. SECURITY AUDIT

| Issue | Risk |
|-------|------|
| `/api/orders/:id` GET — no ownership check | **MEDIUM** |
| `/api/marketplace/orders/:id/status` — any auth user can update | **HIGH** |
| `/api/marketplace/inventory` POST — any auth user can update | **MEDIUM** |
| `/api/marketplace/vendor-stores` — no seller validation | **MEDIUM** |
| `/api/refunds` — no ownership validation | **MEDIUM** |
| `/api/marketplace/returns` — no dispute authorization | **MEDIUM** |
| No escrow protection | **HIGH** — no escrow system exists |

## 7. EXTRACTION READINESS

| Subsystem | Status | Blocker |
|-----------|--------|---------|
| Marketplace Core | **PARTIALLY READY** | Cart/Wishlist/Reviews |
| Orders | **PARTIALLY READY** | No ownership checks |
| Transactions | **PARTIALLY READY** | Refund duplication |
| Escrow | **BLOCKED** | No escrow system |
| Shipping | **READY** | None |
| Delivery | **PARTIALLY READY** | Order status |
| Disputes | **PARTIALLY READY** | Returns/Refunds |
| Moderation | **READY** | Already in moderation module |
| Analytics | **READY** | Vendor analytics |

## 8. EXTRACTION ESTIMATE

| Metric | Estimate |
|--------|----------|
| Routes | ~23 marketplace routes |
| Services | 1 (marketplace-service) |
| Tables | ~13 marketplace tables |
| Lines removable from server.js | ~500 |
| **Estimated server.js reduction** | **4,650 → ~4,150** |

## 9. PROPOSED MODULE STRUCTURE

```
src/modules/marketplace/
├── marketplace-core-routes.js     (cart, wishlist, reviews)
├── marketplace-order-routes.js    (orders, order status)
├── marketplace-transaction-routes.js (refunds, returns)
├── marketplace-shipping-routes.js (addresses, shipping methods)
├── marketplace-dispute-routes.js  (disputes, returns)
├── marketplace-analytics-routes.js (vendor analytics, admin)
├── marketplace-helpers.js         (shared marketplace logic)
```

## 10. EXTRACTION ORDER

1. **Helpers** — shared logic
2. **Analytics** — vendor analytics, admin marketplace
3. **Shipping** — addresses, shipping methods
4. **Orders** — orders, order status
5. **Transactions** — refunds, returns
6. **Disputes** — returns, disputes
7. **Core Marketplace** — cart, wishlist, reviews

## 11. RISK ASSESSMENT

| Risk | Severity |
|------|----------|
| No escrow protection | **HIGH** |
| Order status update without authorization | **HIGH** |
| No ownership checks on orders | **MEDIUM** |
| Refund duplication (marketplace vs payment) | **MEDIUM** |
| No seller validation | **MEDIUM** |

## 12. FINAL VERDICT

| Metric | Score |
|--------|-------|
| **Marketplace Health** | **68/100** |
| **Extraction Readiness** | **72/100** |
| **Security** | **58/100** |
| **Maintainability** | **62/100** |

### Final Status: **CONDITIONAL GO**

**Conditions before full extraction:**
1. Add ownership checks to orders, refunds, returns
2. Add seller validation to vendor-stores, inventory
3. Add authorization to order status updates
4. Resolve refund duplication (marketplace vs payment)
5. Defer Escrow until designed

**Recommended: Extract Shipping, Analytics, Orders, Transactions in Phase 9.8. Defer Escrow.**

---

*End of Phase 9.7 — Marketplace Domain Audit. No code, route, database, migration, schema, payment, verification, AI, or featured-ads changes were made.*