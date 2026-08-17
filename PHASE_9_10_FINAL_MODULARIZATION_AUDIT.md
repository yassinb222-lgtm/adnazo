# PHASE 9.10 — Final Modularization Audit

**Date:** 2026-08-11  
**Phase:** 9.10  
**Type:** Audit only (NO code, route, extraction, or database changes)

---

## Executive Summary

`server.js` currently stands at **4,521 lines** after Phase 9.9's marketplace cleanup. This audit provides the definitive inventory of the remaining monolith and defines the final extraction roadmap for Phase 10. The file has been reduced from its original monolithic state via 9 phases of modularization but still contains substantial inline business logic that can be extracted.

---

## Section 1 — Remaining Route Inventory

### 1.1 Authentication (2 routes)
| Route | Method | Line Range (approx) | Extraction Difficulty |
|-------|--------|---------------------|----------------------|
| `/api/register` | POST | 300–330 | LOW |
| `/api/login` | POST | 332–380 | LOW |
| **Count:** 2 | | | **EASY** |

### 1.2 Verification & Trust (30 routes)
| Route | Method | Category |
|-------|--------|----------|
| `/api/verification/request` | POST | Verification |
| `/api/verification/upload` | POST | Verification |
| `/api/verification/status` | GET | Verification |
| `/api/verification/status` | GET | Verification (DUPLICATE) |
| `/api/my-verification-status` | GET | Verification |
| `/api/verification/submit` | POST | Verification |
| `/api/verification-request` | POST | Verification |
| `/api/verification/notifications` | GET | Verification |
| `/api/verification/notifications/:id/read` | PATCH | Verification |
| `/api/verification/stats` | GET | Verification |
| `/api/admin/verification` | GET | Verification (Admin) |
| `/api/admin/verification/:id/approve` | PATCH | Verification (Admin) |
| `/api/admin/verification/:id/reject` | PATCH | Verification (Admin) |
| `/api/admin/verification/:id/brand-badge` | PATCH | Verification (Admin) |
| `/api/admin/verifications` | GET | Verification (Admin) |
| `/api/verification/requests` | GET | Verification (Admin) |
| `/api/verification/:id` | GET | Verification (Admin) |
| `/api/admin/verification/approve` | POST | Verification (Admin) |
| `/api/admin/verification/reject` | POST | Verification (Admin) |
| `/api/admin/verification/request-documents` | POST | Verification (Admin) |
| `/api/verification/review` | POST | Verification (Admin) |
| `/api/advertisers/verified` | GET | Verification |
| `/api/brands/verified` | GET | Verification |
| `/api/trust-score/:advertiserId` | GET | Trust |
| `/api/advertiser-verifications` | POST | Verification |
| `/api/advertiser-verifications` | GET | Verification |
| `/api/advertiser-verifications/:id` | GET | Verification |
| `/api/advertiser-verifications/:id/approve` | PATCH | Verification (Admin) |
| `/api/advertiser-verifications/:id/reject` | PATCH | Verification (Admin) |
| **Count:** 30 | | **HIGH** — Most complex domain, many overlapping endpoints |

### 1.3 Admin (14 routes)
| Route | Method |
|-------|--------|
| `/api/admin/dashboard` | GET |
| `/api/admin/users` | GET |
| `/api/admin/users/:id/role` | PATCH |
| `/api/admin/users/:id` | DELETE |
| `/api/admin/advertisers` | GET |
| `/api/admin/advertisers/:id` | DELETE |
| `/api/admin/ads` | GET |
| `/api/admin/ads/:id/approve` | PATCH |
| `/api/admin/ads/:id/reject` | PATCH |
| `/api/admin/ads/:id/archive` | PATCH |
| `/api/admin/ads/:id` | DELETE |
| `/api/admin/import/csv` | POST |
| `/api/admin/import/json` | POST |
| `/api/admin/import/api` | POST |
| `/api/admin/import/logs` | GET |
| **Count:** 15 | **MEDIUM** |

### 1.4 Campaigns & Advertising Network (10 routes)
| Route | Method | Notes |
|-------|--------|-------|
| `/api/campaigns` | POST | campaignService |
| `/api/campaigns/:id` | PUT | campaignService |
| `/api/campaigns/:id/pause` | PATCH | campaignService |
| `/api/campaigns/:id/resume` | PATCH | campaignService |
| `/api/campaigns` | GET | campaignService |
| `/api/campaigns/:id/track-impression` | POST | campaignService |
| `/api/campaigns/:id/track-click` | POST | campaignService |
| `/api/campaigns/:id/pause` | POST | advertisingNetworkService (DUPLICATE) |
| `/api/campaigns/:id/resume` | POST | advertisingNetworkService (DUPLICATE) |
| `/api/campaigns/:id/track-impression` | POST | advertisingNetworkService (DUPLICATE) |
| `/api/campaigns/:id/track-click` | POST | advertisingNetworkService (DUPLICATE) |
| **Count:** 11 (with 4 duplicates) | | **CONFLICTED** — duplicate pause/resume/track routes |

### 1.5 Trust & Ratings (16 routes)
| Route | Method |
|-------|--------|
| `/api/reviews` (trust) | POST |
| `/api/reviews/:id` | PUT |
| `/api/reviews/:id` | DELETE |
| `/api/advertisers/:id/reviews` | GET |
| `/api/advertisers/:id/trust-score` | GET |
| `/api/advertisers/rankings` | GET |
| `/api/admin/reviews/approve` | POST |
| `/api/admin/reviews/hide` | POST |
| `/api/admin/reviews/delete` | POST |
| `/api/reviews/report` | POST |
| `/api/reviews` | GET |
| `/api/admin/reviews` | GET |
| `/api/admin/reviews/:id/approve` | PATCH |
| `/api/admin/reviews/:id/hide` | PATCH |
| `/api/admin/reviews/:id/delete` | PATCH |
| `/api/rankings/advertisers` | GET |
| `/api/rankings/brands` | GET |
| `/api/rankings/products` | GET |
| `/api/advertisers/:id/rating-stats` | GET |
| **Count:** 19 | **MEDIUM-HIGH** |

### 1.6 Social (14 routes)
| Route | Method |
|-------|--------|
| `/api/follow` | POST / DELETE |
| `/api/followers` | GET |
| `/api/following` | GET |
| `/api/followers/stats` | GET |
| `/api/likes` | POST / DELETE |
| `/api/save-item` | POST / DELETE |
| `/api/saved-items` | GET |
| `/api/shares` | POST |
| `/api/shares/count` | GET |
| `/api/activity-feed` | GET |
| `/api/trending-activity` | GET |
| **Count:** 14 | **MEDIUM** |

### 1.7 Subscription & Monetization (5 routes)
| Route | Method |
|-------|--------|
| `/api/featured-ads` | GET |
| `/api/ads/:id/pin` | POST |
| `/api/pinned-ads` | GET |
| `/api/coupons` | POST |
| `/api/coupons` | GET |
| **Count:** 5 | **MEDIUM** |

### 1.8 Marketplace Core (12 routes)
| Route | Method |
|-------|--------|
| `/api/cart` | POST / GET |
| `/api/reviews` (product) | POST |
| `/api/products/:id/reviews` | GET |
| `/api/wishlist` | POST / GET |
| `/api/marketplace/vendor-stores` | POST / GET |
| `/api/marketplace/variants` | POST |
| `/api/marketplace/variants/:productId` | GET |
| `/api/marketplace/inventory` | POST |
| `/api/marketplace/inventory/:productId` | GET |
| **Count:** 12 | **MEDIUM** |

### 1.9 Mobile (16 routes)
| Route | Method |
|-------|--------|
| `/api/mobile/register-device` | POST |
| `/api/mobile/login` | POST |
| `/api/mobile/logout` | POST |
| `/api/mobile/refresh-token` | POST |
| `/api/mobile/fcm-token` | POST |
| `/api/mobile/config` | GET |
| `/api/mobile/version` | GET |
| `/api/mobile/analytics` | POST |
| `/api/mobile/sync` | GET |
| `/api/mobile/deep-link` | POST |
| `/api/mobile/deep-link/:code` | GET |
| `/api/mobile/qr-code` | POST |
| `/api/mobile/qr-code/:id` | GET |
| `/api/mobile/messages` | POST / GET |
| `/api/mobile/update-version` | POST |
| **Count:** 16 | **MEDIUM** |

### 1.10 AI (10 routes)
| Route | Method |
|-------|--------|
| `/api/ai/search` | POST |
| `/api/ai/recommend` | POST |
| `/api/ai/categorize` | POST |
| `/api/ai/generate-seo` | POST |
| `/api/ai/generate-description` | POST |
| `/api/ai/moderate-content` | POST |
| `/api/ai/detect-fraud` | POST |
| `/api/ai/chat` | POST |
| `/api/ai/trends` | GET |
| `/api/ai/insights` | GET |
| **Count:** 10 | **LOW-MEDIUM** |

### 1.11 Payment / ERP / Global Expansion — Placeholder Comment Blocks
- `// ===== Enterprise Payment System API =====` — 26 comment-only placeholder lines (no executable routes; actual routes served by payment modules)
- `// ===== Enterprise ERP & Business Management System API =====` — 10 comment-only placeholder lines (served by enterprise modules)
- `// ===== Enterprise Global Expansion System API =====` — 4 comment-only placeholder lines (served by enterprise-global module)
- **Count:** 0 executable routes — **KEEP INLINE as documentation comments or DELETE in Phase 10**

### 1.12 Other / Infrastructure
- `GET /` — index.html (root)
- Socket.io handlers: `joinConversation`, `sendMessage`, `typing`, `notification` (lines ~4450+)
- `initializeDatabase()` — large DB schema bootstrap function (~800+ lines)
- `validateCampaignSchema()` — schema validation helper

---

## Section 2 — Remaining Service Inventory

### Services directly instantiated/required in server.js

| Service | Purpose | Route Ownership | Dependency Count | Classification |
|---------|---------|-----------------|------------------|----------------|
| `marketplaceService` | Cart, wishlist, vendor stores, variants, inventory | Marketplace Core (12 routes) | High (module + inline) | **PARTIALLY_READY** |
| `marketplaceModeration` | Moderation subsystem | Mounted module | Low | **READY** |
| `advertisementManager` | Ad management | Mounted module | Medium | **READY** |
| `advertisementEngine` | Ad engine | Mounted module | Medium | **READY** |
| `trustReputationEngine` | Trust engine | Mounted module | Medium | **READY** |
| `monetizationEngine` | Monetization | Mounted module | Medium | **READY** |
| `businessPlatform` | Business platform | Mounted module | Medium | **READY** |
| `searchDiscoveryPlatform` | Search & discovery | Mounted module | Medium | **READY** |
| `analyticsIntelligencePlatform` | Analytics | Mounted module | Medium | **READY** |
| `notificationPlatform` | Notifications | Mounted module | Medium | **READY** |
| `aiIntelligencePlatform` | AI | Mounted module | Medium | **READY** |
| `paymentFinancialPlatform` | Payment | Mounted module | Medium | **READY** |
| `securityPlatform` | Security | Mounted module | Medium | **READY** |
| `performancePlatform` | Performance | Mounted module | Medium | **READY** |
| `uiuxPlatform` | UI/UX | Mounted module | Medium | **READY** |
| `mobileApiPlatform` | Mobile API | Mounted module | Medium | **READY** |
| `seoGrowthPlatform` | SEO | Mounted module | Medium | **READY** |
| `seoV2Platform` | SEO v2 | Mounted module | Medium | **READY** |
| `devopsPlatform` | DevOps | Mounted module | Medium | **READY** |
| `productionHardening` | Production | Mounted module | Medium | **READY** |
| `betaLaunchPlatform` | Beta | Mounted module | Medium | **READY** |
| `realityCheckPlatform` | Reality check | Mounted module | Medium | **READY** |
| `mobileBackendService` | Mobile backend | Mobile routes (16) | Medium | **PARTIALLY_READY** |
| `aiService` | AI service | AI routes (10) | Medium | **PARTIALLY_READY** |
| `socialService` | Social features | Social routes (14) | Medium | **PARTIALLY_READY** |
| `subscriptionMonetizationService` | Subscriptions | Subscription routes (5) | Medium | **PARTIALLY_READY** |
| `advertisingNetworkService` | Ad network | Campaign routes (duplicates) | High | **PARTIALLY_READY** |
| `campaignService` (inline require) | Campaigns | Campaign routes (7) | High | **PARTIALLY_READY** |
| `trustReputationService` (inline require) | Trust reputation | Trust routes | Medium | **PARTIALLY_READY** |
| `paymentService` (inline require) | Payments | (already extracted) | Medium | **READY** |
| `searchApi` | Search | Mounted | Medium | **READY** |
| `pwaApi` | PWA | Mounted | Medium | **READY** |
| `billingApi` | Billing | Mounted | Medium | **READY** |
| `intelligenceApi` | Intelligence | Mounted | Medium | **READY** |
| `auditLogService` | Audit log | Mounted | Low | **READY** |
| `monitoringCenter` | Monitoring | Mounted | Low | **READY** |
| `mockApiRoutes` | Mock API | Mounted | Low | **READY** |
| `enterprisePaymentService` | Enterprise payments | Mounted modules | Medium | **READY** |
| `erpService` | ERP | Mounted modules | Medium | **READY** |
| `globalExpansionService` | Global | Mounted modules | Medium | **READY** |

---

## Section 3 — Remaining Inline Helper Audit

| Function | Usage Count | Reusability | Classification |
|----------|-------------|-------------|----------------|
| `createNotification(userId, type, title, message, metadata)` | 15+ (verification, ads, reviews) | HIGH — generic notification insert | **MOVE_TO_UTILS** |
| `createVerificationNotification(...)` | 8+ (verification routes) | MEDIUM — verification-specific | **MOVE_TO_UTILS** (verification module) |
| `insertImportLog({...})` | 4 (import routes) | MEDIUM — import-specific | **MOVE_TO_UTILS** (import module) |
| `importAdsFromRecords({...})` | 3 (import routes) | MEDIUM — import-specific | **MOVE_TO_UTILS** (import module) |
| `fetchExternalJson(url)` | 1 (import api) | MEDIUM | **MOVE_TO_UTILS** |
| `updateTypingStatus(conversationId, userId)` | 1 (socket) | LOW | **KEEP_INLINE** (socket context) |
| `initializeDatabase()` | 1 (startup) | LOW — huge schema bootstrap | **KEEP_INLINE** (or move to separate db-init module) |
| `validateCampaignSchema()` | 1 (startup) | LOW | **KEEP_INLINE** |

---

## Section 4 — Remaining Duplicate Route Audit

### 4.1 Duplicate / Conflicting Campaign Routes
| Conflict | Route | First Definition | Second Definition |
|----------|-------|------------------|-------------------|
| DUPLICATE | `POST /api/campaigns/:id/pause` | campaignService (PATCH section) | advertisingNetworkService (POST section) |
| DUPLICATE | `POST /api/campaigns/:id/resume` | campaignService (PATCH section) | advertisingNetworkService (POST section) |
| DUPLICATE | `POST /api/campaigns/:id/track-impression` | campaignService | advertisingNetworkService |
| DUPLICATE | `POST /api/campaigns/:id/track-click` | campaignService | advertisingNetworkService |

**Impact:** The advertisingNetworkService versions (defined later) SHADOW the campaignService versions for the same HTTP method+path. This is a **CONFLICT** that must be resolved in Phase 10.

### 4.2 Duplicate Verification Routes
| Route | First | Second |
|-------|-------|--------|
| `GET /api/verification/status` | Lines ~350 (v2) | Lines ~500 (legacy) |

**Impact:** Two handlers for the same path. The second definition SHADOWS the first. This is **CONFLICTED**.

### 4.3 Unreachable Routes
- The `marketing-moderation` and most mounted platform modules have placeholder/comment-only sections in server.js that no longer contain executable logic (e.g., Payment API, ERP API, Global Expansion API sections are comment-only).

---

## Section 5 — Remaining Dead Code Audit

### 5.1 Unused Imports
| Import | Status | Notes |
|--------|--------|-------|
| `enterprisePaymentService`, `erpService`, `globalExpansionService` | **POSSIBLY UNUSED INLINE** | Referenced only in comment blocks in server.js; actual logic in modules. Verify before removal. |
| `isAdminRole` | **POSSIBLY UNUSED** | `buildAdminDashboardPayload` is used; `isAdminRole` may be unused. Verify. |

### 5.2 Unused Helpers
| Helper | Status |
|--------|--------|
| `updateTypingStatus` | Used by socket — **KEEP** |
| `fetchExternalJson` | Used by import api — **KEEP** |

### 5.3 Deprecated / Placeholder Route Blocks (comment-only)
| Section | Lines (approx) | Removable |
|---------|----------------|-----------|
| Payment System API placeholder comments | ~26 | YES |
| ERP & Business Management placeholder comments | ~10 | YES |
| Global Expansion placeholder comments | ~4 | YES |
| Subscription & Monetization empty comments | ~15 | YES |
| Featured Ads comment block | ~2 | YES |
| **Estimated removable comment lines:** | **~57** | |

### 5.4 Estimated Removable Lines (validated dead/comment code)
**~60–80 lines** of comment-only/placeholder/non-executable code.

---

## Section 6 — Domain Extraction Readiness Matrix

| Domain | Status | Notes |
|--------|--------|-------|
| **Admin** | **READY** | 15 routes, self-contained, uses pool + createNotification. Extract to `src/modules/admin/admin-routes.js`. |
| **AI** | **READY** | 10 routes, thin wrappers over `aiService`. Extract to `src/modules/ai/`. |
| **Social** | **READY** | 14 routes, self-contained over `socialService`. Extract to `src/modules/social/`. |
| **Mobile** | **READY** | 16 routes, self-contained over `mobileBackendService`. Extract to `src/modules/mobile/`. |
| **ERP** | **READY** | Already extracted to enterprise modules; server.js has only comment stubs. |
| **Global** | **READY** | Already extracted to enterprise-global module; server.js has only comment stubs. |
| **Verification** | **BLOCKED** | 30 routes with duplicate `GET /api/verification/status` and legacy overlap. Needs conflict resolution + consolidation before extraction. |
| **Marketplace Core** | **PARTIALLY READY** | 12 routes remain (cart, wishlist, vendor-stores, variants, inventory). Order/analytics/shipping/transactions/disputes already extracted. Remaining core can be extracted. |
| **Search** | **READY** | Already extracted to search module; server.js has no inline search routes. |
| **Notifications** | **PARTIALLY READY** | `createNotification` helper is inline; notification routes are in modules. Helper should move to utils. |
| **Campaigns/Ads Network** | **BLOCKED** | Duplicate pause/resume/track routes between `campaignService` and `advertisingNetworkService`. Needs conflict resolution first. |
| **Authentication** | **READY** | 2 routes (register/login). Extract to `src/modules/auth/`. |

---

## Section 7 — Security Audit

### 7.1 Public Write Endpoints (unauthenticated)
| Endpoint | Method | Severity |
|----------|--------|----------|
| `GET /api/marketplace/shipping-methods` | GET | INFO (read-only) |
| `POST /api/campaigns/:id/track-impression` | POST | MEDIUM — public write, no auth, no rate limit |
| `POST /api/campaigns/:id/track-click` | POST | MEDIUM — public write, no auth, no rate limit |
| `POST /api/ai/search` | POST | MEDIUM — public write, no auth |
| `POST /api/ai/generate-description` | POST | MEDIUM — public write, no auth |
| `POST /api/ai/moderate-content` | POST | MEDIUM — public write, no auth |
| `POST /api/ai/detect-fraud` | POST | MEDIUM — public write, no auth |
| `POST /api/mobile/refresh-token` | POST | LOW — required for token refresh |
| `POST /api/mobile/login` | POST | LOW — required for login |

### 7.2 Missing Ownership Checks
| Endpoint | Issue | Severity |
|----------|-------|----------|
| `POST /api/marketplace/inventory` | Uses `product_id` from body without verifying ownership of product | MEDIUM |
| `POST /api/marketplace/variants` | Uses `product_id` from body without verifying ownership | MEDIUM |
| `POST /api/marketplace/addresses` | No check that address belongs to user (uses req.user.id in create, but no scope enforcement on updates) | LOW |
| `PUT /api/reviews/:id` | Checks `user_id = req.user.id` — OK | OK |
| `DELETE /api/reviews/:id` | Checks `user_id = req.user.id` — OK | OK |

### 7.3 Missing Authorization
| Endpoint | Issue | Severity |
|----------|-------|----------|
| `GET /api/verification/status` | Duplicate route — one may lack consistent auth | MEDIUM |
| `GET /api/admin/import/logs` | Has `requireRole("admin")` — OK | OK |
| `POST /api/campaigns/:id/track-*` | Public, no role — intentional for tracking but should be rate-limited | MEDIUM |

### 7.4 Missing Validation
| Endpoint | Issue | Severity |
|----------|-------|----------|
| `POST /api/mobile/register-device` | No validation of device_uuid format | LOW |
| `POST /api/mobile/analytics` | No validation of event_name/event_value | LOW |
| `POST /api/ai/chat` | No message length validation | LOW |
| `POST /api/reviews/report` | Validates reason enum — OK | OK |

---

## Section 8 — server.js Reduction Forecast

**Current size:** 4,521 lines

### Removable Lines Breakdown
| Category | Estimated Lines |
|----------|-----------------|
| Authentication routes (2) | ~80 |
| AI routes (10) | ~150 |
| Social routes (14) | ~250 |
| Mobile routes (16) | ~350 |
| Marketplace Core routes (12) | ~200 |
| Admin routes (15) | ~300 |
| Campaign routes (7 + 4 dup) | ~150 |
| Trust & Ratings routes (19) | ~350 |
| Verification routes (30) | ~600 |
| Comment-only placeholder blocks | ~80 |
| Inline helpers (move to utils) | ~150 |
| **Total removable** | **~2,660** |

### Forecast
| Scenario | Final Size (approx) |
|----------|---------------------|
| **Best Case** (all routes extracted + helpers moved + comments removed) | ~1,400 lines |
| **Likely Case** (major domains extracted, DB init + socket remain) | ~1,800 lines |
| **Worst Case** (verification + campaigns blocked, only easy domains extracted) | ~2,500 lines |

---

## Section 9 — Phase 10 Roadmap

| Phase | Domain | Estimated Line Reduction | Priority |
|-------|--------|--------------------------|----------|
| 10.1 | Authentication extraction | ~80 | HIGH |
| 10.2 | AI extraction | ~150 | HIGH |
| 10.3 | Social extraction | ~250 | HIGH |
| 10.4 | Mobile extraction | ~350 | HIGH |
| 10.5 | Admin extraction | ~300 | MEDIUM |
| 10.6 | Marketplace Core extraction | ~200 | MEDIUM |
| 10.7 | Trust & Ratings extraction | ~350 | MEDIUM |
| 10.8 | Campaign conflict resolution + extraction | ~150 | MEDIUM (resolve conflict first) |
| 10.9 | Verification consolidation + extraction | ~600 | LOW (most complex, needs conflict resolution) |
| 10.10 | Comment/placeholder cleanup + helper migration | ~230 | HIGH |
| **TOTAL** | | **~2,660** | |

**Recommended order:** Start with LOW-complexity, HIGH-certainty domains (Auth, AI, Social, Mobile) to build momentum and reduce risk, then tackle Medium domains, and finally the BLOCKED domains (Verification, Campaigns) after conflict resolution.

---

## Section 10 — Final Architecture Assessment

| Metric | Score | Rationale |
|--------|-------|-----------|
| **Architecture Health** | **72/100** | Strong modularization progress (9 phases), but inline monolith remains for verification, campaigns, admin, social, mobile, AI. |
| **Maintainability** | **68/100** | server.js still 4,521 lines; duplicate routes and comment blocks reduce maintainability. |
| **Security** | **70/100** | Good use of `auth`/`requireRole` on most routes, but several public write endpoints and missing ownership checks remain. |
| **Modularity** | **75/100** | ~40 modules extracted and mounted; remaining inline domains are extractable. |
| **Extraction Completion** | **65/100** | ~40% of the original monolith extracted; ~2,660 lines (~59%) remain extractable. |

**Overall Assessment:** The codebase has made significant modularization progress through Phases 7–9. The remaining inline code is concentrated in well-defined domains (Verification, Trust, Admin, Social, Mobile, AI, Marketplace Core, Campaigns) that are individually extractable. The primary blockers for full extraction are: (1) duplicate verification routes, (2) conflicting campaign routes between two services, and (3) the large inline `initializeDatabase()` bootstrap. Phase 10 can safely complete extraction following the recommended roadmap.

---

## Deliverable

This document serves as **PHASE_9_10_FINAL_MODULARIZATION_AUDIT.md** — the definitive inventory of the remaining monolith and the extraction roadmap for Phase 10.

## Restrictions Compliance

- ✅ NO code changes
- ✅ NO route changes
- ✅ NO extraction
- ✅ NO migrations
- ✅ NO database changes
- ✅ NO schema changes
- ✅ NO payment changes
- ✅ NO verification changes
- ✅ NO AI changes
- ✅ NO featured-ads changes

**Audit only.**