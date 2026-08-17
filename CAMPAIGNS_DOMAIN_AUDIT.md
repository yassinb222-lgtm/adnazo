# CAMPAIGNS & MARKETING — DOMAIN AUDIT

**Phase:** 8.7 — Campaigns & Marketing Audit (AUDIT ONLY)
**Type:** Read-only analysis. Zero code modifications.
**Date:** 2026-08-10
**Scope:** All Campaign, Advertising Network, Promotion, Featured Ads, Monetization, and Marketing routes remaining in `server.js`.

---

## 1. Executive Summary

The Campaign & Marketing domain is the **most fragmented and duplicated domain** remaining in `server.js`. The audit identified **three independent, overlapping implementations** of campaign functionality, all registered against the same URL paths, resulting in **8 shadowed duplicate routes**, **2 semantically duplicate route pairs**, and **1 dead service** (`featured-ads-service.js`) that is never imported.

Three services (`campaign-service.js`, `advertising-network-service.js`, `subscription-monetization-service.js`) plus one mounted engine (`monetization-engine.js`) implement overlapping campaign/billing/featured logic. Because Express routes are matched first-in-first-wins, the first-registered handlers (the raw `campaignService` block at line 2366) silently shadow the later `advertisingNetworkService` block (line 4863). This means **~177 lines of route code is dead at runtime**, and the two services will diverge in behavior with no detection.

Total remaining campaign-domain footprint: **~760 lines** across `server.js` plus **~1,599 lines** in 4 supporting service files. Safe extraction is estimated to remove **~592 lines** from `server.js` (an **8.3% reduction** of the 7,139-line file).

---

## 2. Route Inventory

### 2.1 Campaign CRUD & Lifecycle — `campaign-service.js` (LIVE, FIRST-REGISTERED)

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| C1 | POST | `/api/campaigns` | `campaignService.createCampaign` | 2370 | LIVE (first) |
| C2 | PUT | `/api/campaigns/:id` | `campaignService.updateCampaign` | 2393 | LIVE (first) |
| C3 | PATCH | `/api/campaigns/:id/pause` | `campaignService.pauseCampaign` | 2403 | LIVE (first) |
| C4 | PATCH | `/api/campaigns/:id/resume` | `campaignService.resumeCampaign` | 2413 | LIVE (first) |
| C5 | GET | `/api/campaigns` | `campaignService.getCampaigns` | 2423 | LIVE (first) |
| C6 | GET | `/api/campaigns/:id/stats` | `campaignService.getCampaignStats` | 2435 | LIVE (first) |
| C7 | GET | `/api/admin/ad-revenue` | `campaignService.getAdminAdRevenue` | 2445 | LIVE |
| C8 | POST | `/api/campaigns/:id/track-impression` | `campaignService.trackImpression` | 2455 | LIVE (first) |
| C9 | POST | `/api/campaigns/:id/track-click` | `campaignService.trackClick` | 2465 | LIVE (first) |
| C10 | GET | `/api/ads/:id/priority-score` | `campaignService.getAdPriorityScore` | 2475 | LIVE |

### 2.2 Campaign CRUD — `advertising-network-service.js` (SHADOWED / DEAD AT RUNTIME)

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| A1 | POST | `/api/campaigns` | `advertisingNetworkService.createCampaign` | 4866 | **SHADOWED** by C1 |
| A2 | GET | `/api/campaigns` | `advertisingNetworkService.getCampaigns` | 4886 | **SHADOWED** by C5 |
| A3 | PUT | `/api/campaigns/:id` | `advertisingNetworkService.updateCampaign` | 4897 | **SHADOWED** by C2 |
| A4 | DELETE | `/api/campaigns/:id` | `advertisingNetworkService.deleteCampaign` | 4907 | **ONLY DELETE** (no counterpart) |
| A5 | GET | `/api/campaigns/:id/stats` | `advertisingNetworkService.getCampaignStats` | 4917 | **SHADOWED** by C6 |
| A6 | POST | `/api/campaigns/:id/pause` | `advertisingNetworkService.pauseCampaign` | 4930 | **CONFLICT** (POST vs C3 PATCH) |
| A7 | POST | `/api/campaigns/:id/resume` | `advertisingNetworkService.resumeCampaign` | 4940 | **CONFLICT** (POST vs C4 PATCH) |
| A8 | GET | `/api/admin/ad-network/revenue` | `advertisingNetworkService.getAdminAdRevenue` | 4950 | LIVE (unique path) |
| A9 | POST | `/api/sponsored-ads` | `advertisingNetworkService.createSponsoredAd` | 4960 | LIVE (unique) |
| A10 | GET | `/api/sponsored-ads` | `advertisingNetworkService.getSponsoredAds` | 4974 | LIVE (unique) |
| A11 | POST | `/api/premium-ads` | `advertisingNetworkService.createPremiumAd` | 4985 | LIVE (unique) |
| A12 | GET | `/api/premium-ads` | `advertisingNetworkService.getPremiumAds` | 4999 | LIVE (unique) |
| A13 | POST | `/api/campaigns/:id/track-impression` | `advertisingNetworkService.trackImpression` | 5009 | **SHADOWED** by C8 |
| A14 | POST | `/api/campaigns/:id/track-click` | `advertisingNetworkService.trackClick` | 5020 | **SHADOWED** by C9 |
| A15 | POST | `/api/campaigns/:id/track-conversion` | `advertisingNetworkService.trackConversion` | 5031 | LIVE (unique) |

### 2.3 Subscription & Monetization — `subscription-monetization-service.js` (LIVE)

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| S1 | GET | `/api/plans` | `subscriptionMonetizationService.getPlans` | 4703 | LIVE |
| S2 | POST | `/api/subscriptions/create` | `subscriptionMonetizationService.createSubscription` | 4713 | LIVE |
| S3 | POST | `/api/subscriptions/renew` | `subscriptionMonetizationService.renewSubscription` | 4732 | LIVE |
| S4 | POST | `/api/subscriptions/cancel` | `subscriptionMonetizationService.cancelSubscription` | 4742 | LIVE |
| S5 | GET | `/api/subscriptions/my-plan` | `subscriptionMonetizationService.getMyPlan` | 4752 | LIVE |
| S6 | GET | `/api/payments/history` | `subscriptionMonetizationService.getPaymentHistory` | 4762 | LIVE |
| S7 | GET | `/api/admin/revenue` | `subscriptionMonetizationService.getAdminRevenue` | 4772 | LIVE |
| S8 | POST | `/api/ads/:id/feature` | `subscriptionMonetizationService.featureAd` | 4782 | **SHADOWED** by F1 |
| S9 | GET | `/api/featured-ads` | `subscriptionMonetizationService.getFeaturedAds` | 4792 | LIVE |
| S10 | POST | `/api/ads/:id/pin` | `subscriptionMonetizationService.pinAd` | 4802 | LIVE |
| S11 | GET | `/api/pinned-ads` | `subscriptionMonetizationService.getPinnedAds` | 4813 | LIVE |
| S12 | POST | `/api/coupons` | `subscriptionMonetizationService.createCoupon` | 4824 | LIVE |
| S13 | GET | `/api/coupons` | `subscriptionMonetizationService.getCoupons` | 4844 | LIVE |
| S14 | GET | `/api/invoices` | `subscriptionMonetizationService.getInvoices` | 4854 | LIVE |

### 2.4 Featured Ads Logic (raw SQL) — `server.js` (LIVE, FIRST-REGISTERED)

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| F1 | POST | `/api/ads/:id/feature` | Raw SQL + `getUserSubscription` | 800 | LIVE (first) |
| F2 | POST | `/api/ads/:id/unfeature` | Raw SQL | 840 | LIVE |

### 2.5 Subscription helpers & routes — `server.js` (LIVE)

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| H1 | GET | `/api/subscription/plans` | `pool.query` | ~300 | LIVE |
| H2 | GET | `/api/subscription/my` | `getUserSubscription` | ~302 | LIVE |
| H3 | POST | `/api/subscription/subscribe` | — | ~324 | LIVE |
| H4 | POST | `/api/cancel-subscription` | — | ~392 | LIVE |
| H5 | GET | `/api/subscription/usage` | `getUserSubscription` + `getFreePlan` | 891 | LIVE |
| H6 | helper | `getUserSubscription(userId)` | — | ~268 | LIVE (used by H5, F1, C-routes, ads) |
| H7 | helper | `getFreePlan()` | — | ~283 | LIVE (used by H5, checkAdLimit) |
| H8 | helper | `checkAdLimit(userId)` | — | 866 | LIVE (used at line 3506) |

### 2.6 Monetization Engine (mounted) — `monetization-engine.js` (LIVE, mounted at `/api` line 177)

| # | Method | Path | Handler | Line |
|---|--------|------|---------|------|
| M1 | GET | `/api/billing/plans` | — | 392 |
| M2 | POST | `/api/billing/subscribe` | `auth` | 400 |
| M3 | POST | `/api/billing/cancel` | `auth` | 409 |
| M4 | GET | `/api/billing/entitlements` | `auth` | 422 |
| M5 | GET | `/api/billing/invoices` | `auth` | 427 |
| M6 | GET | `/api/billing/invoices/:id` | `auth` | 433 |
| M7 | POST | `/api/billing/payments` | `auth` | 442 |
| M8 | POST | `/api/billing/refunds` | `auth` | 450 |
| M9 | GET | `/api/billing/subscription/history` | `auth` | 459 |
| M10 | POST | `/api/billing/renewals/process` | `auth, requireAdmin` | 465 |
| M11 | GET | `/api/billing/revenue` | `auth, requireAdmin` | 471 |
| M12 | POST | `/api/billing/boosts` | `auth` | 476 |

### 2.7 Related / Marketing routes

| # | Method | Path | Handler | Line | Status |
|---|--------|------|---------|------|--------|
| R1 | GET | `/api/search-boost/:id` | `verificationTrustService.getSearchBoost` | 4691 | LIVE (Trust domain, marketing-adjacent) |

---

## 3. Dependency Analysis

### 3.1 Dependency Graph

```
                        ┌─────────────────────────────────────────────┐
                        │              server.js (in-file)            │
                        └─────────────────────────────────────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        │                               │                               │
        ▼                               ▼                               ▼
┌───────────────────┐      ┌──────────────────────┐      ┌──────────────────────────┐
│  campaign-service │      │ advertising-network  │      │ subscription-monetization │
│  (466 lines)      │      │ -service (425 lines) │      │ -service (309 lines)      │
│  L2367 IMPORT     │      │  L27 IMPORT          │      │  L26 IMPORT               │
└───────────────────┘      └──────────────────────┘      └──────────────────────────┘
        │                           │                              │
        │                           │                              │
        ▼                           ▼                              ▼
┌───────────────────┐      ┌──────────────────────┐      ┌──────────────────────────┐
│  - createCampaign │      │  - createCampaign     │      │  - getPlans              │
│  - updateCampaign │      │  - getCampaigns       │      │  - createSubscription    │
│  - pauseCampaign  │      │  - deleteCampaign     │      │  - renewSubscription     │
│  - resumeCampaign │      │  - createSponsoredAd  │      │  - featureAd             │
│  - getCampaigns   │      │  - createPremiumAd    │      │  - getFeaturedAds        │
│  - trackImpress   │      │  - trackConversion    │      │  - pinAd                 │
│  - trackClick     │      │  - getAdminAdRevenue  │      │  - createCoupon          │
│  - getAdPriority  │      │                       │      │  - getInvoices           │
│  - getCampaignStats│     │                       │      └──────────────────────────┘
└───────────────────┘      └──────────────────────┘
        │                           │
        └───────────────┬───────────┘
                        ▼
        ┌─────────────────────────────────────────────┐
        │         monetization-engine.js (441 lines)  │
        │         MOUNTED at /api (L177)              │
        │  - /billing/* (plans, subscribe, invoices,  │
        │    payments, refunds, revenue, boosts)      │
        └─────────────────────────────────────────────┘
```

### 3.2 Cross-Domain Dependencies

| Dependency | Used By (campaign-domain) | Shared With (other domains) |
|------------|---------------------------|------------------------------|
| `recordAdVersion` (L64, from `adHistoryRoutes`) | — (not used by campaign routes directly) | Ads CRUD (L989, 3534, 3577, 3684, 3731, 3753, 3811, 3848, 3906, 3928, 3961) — **11 uses** |
| `subscriptionMonetizationService` (L26) | S1–S14 (4700–4861) | Billing API |
| `advertisingNetworkService` (L27) | A1–A15 (4863–5039) | — |
| `campaignService` (L2367) | C1–C10 (2370–2482) | — |
| `checkAdLimit` (L866) | H5 (subscription/usage), C-block | Ads creation (L3506) |
| `getUserSubscription` (L268) | F1, H5, checkAdLimit | Ads module, Dashboard |
| `getFreePlan` (L283) | H5, checkAdLimit | Ads module |
| `monetizationEngine` (L33, mounted L177) | M1–M12 | Billing, Business |
| `requireRole("admin")` | C7, S7, A8, S12, S13 | Admin routes |
| `auth` middleware | All authenticated routes | Whole server |
| `verificationTrustService.getSearchBoost` (R1) | R1 | Verification/Trust domain |

### 3.3 Service Function Overlap (duplicate logic)

| Function | campaign-service | advertising-network-service | Notes |
|----------|------------------|------------------------------|-------|
| `createCampaign` | ✓ (L8) | ✓ (L5) | **Duplicate** — different signatures |
| `getCampaigns` | ✓ (L96) | ✓ (L30) | **Duplicate** |
| `updateCampaign` | ✓ (L24) | ✓ (L50) | **Duplicate** |
| `pauseCampaign` | ✓ (L48) | ✓ (L73) | **Duplicate** |
| `resumeCampaign` | ✓ (L64) | ✓ (L79) | **Duplicate** |
| `trackImpression` | ✓ (L130) | ✓ (L199) | **Duplicate** |
| `trackClick` | ✓ (L166) | ✓ (L260) | **Duplicate** |
| `getCampaignStats` | ✓ (L447) | ✓ (L373) | **Duplicate** |
| `getAdminAdRevenue` | ✓ (L481) | ✓ (L416) | **Duplicate** |
| `deleteCampaign` | ✗ | ✓ (L67) | Only in advertising-network |
| `endCampaign` | ✓ (L80) | ✗ | Only in campaign-service |
| `getAdPriorityScore` | ✓ (L398) | ✗ | Priority score only here |
| `createSponsoredAd` | ✗ | ✓ (L114) | Only in advertising-network |
| `createPremiumAd` | ✗ | ✓ (L156) | Only in advertising-network |
| `trackConversion` | ✗ | ✓ (L325) | Only in advertising-network |

---

## 4. Risk Matrix

| Route(s) | Risk Level | Rationale |
|-----------|------------|-----------|
| C1–C10 (campaignService block, L2366–2482) | **HIGH** | Live, first-registered, but shares paths with shadowed block. Behavior depends on registration order. |
| A1–A3, A5, A13–A14 (shadowed advertising routes) | **LOW** | Dead at runtime — first-registered handler wins. Safe to remove after confirming no direct service calls. |
| A4 (DELETE `/api/campaigns/:id`) | **MEDIUM** | Only DELETE implementation. Removing the advertising block would lose this capability unless merged. |
| A6–A7 (POST pause/resume vs PATCH pause/resume) | **HIGH** | **Route conflict** — POST and PATCH both hit `/api/campaigns/:id/pause` & `/resume` with different middlewares. HTTP method differs so both are reachable, producing inconsistent behavior. |
| A8–A12, A15 (unique advertising routes) | **MEDIUM** | Unique functionality (sponsored/premium/conversion) — must be preserved in extraction. |
| S1–S14 (subscription-monetization block, L4700–4861) | **MEDIUM** | Self-contained service calls, no shadowing. But shares `/api/plans`, `/api/featured-ads`, `/api/ads/:id/feature` with other blocks. |
| F1–F2 (Featured Ads raw SQL, L797–863) | **HIGH** | Raw SQL + subscription check. **Conflicts with S8** (`POST /api/ads/:id/feature`). First-registered (F1) wins. |
| H1–H8 (subscription helpers, L266–~397, L891) | **CRITICAL** | `getUserSubscription`, `getFreePlan`, `checkAdLimit` are used across Ads, Dashboard, and Campaign domains. Extraction must keep these in shared module. |
| M1–M12 (monetization-engine, mounted L177) | **MEDIUM** | Already modularized. Overlaps conceptually with S1–S14 but uses different `/billing/*` paths. No direct conflict. |
| R1 (search-boost) | **LOW** | Marketing-adjacent, no conflict. |
| `featured-ads-service.js` (399 lines) | **LOW** (dead) | Never imported by server.js. Dead service with promotion logic. |

---

## 5. Duplicate Detection

### 5.1 Shadowed Routes (exact same path+method, first wins)

| Path | Method | First (Live) | Second (Shadowed) |
|------|--------|--------------|-------------------|
| `/api/campaigns` | POST | L2370 (campaignService) | L4866 (advertisingNetworkService) |
| `/api/campaigns` | GET | L2423 (campaignService) | L4886 (advertisingNetworkService) |
| `/api/campaigns/:id` | PUT | L2393 (campaignService) | L4897 (advertisingNetworkService) |
| `/api/campaigns/:id/stats` | GET | L2435 (campaignService) | L4917 (advertisingNetworkService) |
| `/api/campaigns/:id/track-impression` | POST | L2455 (campaignService) | L5009 (advertisingNetworkService) |
| `/api/campaigns/:id/track-click` | POST | L2465 (campaignService) | L5020 (advertisingNetworkService) |
| `/api/ads/:id/feature` | POST | L800 (raw SQL) | L4782 (subscriptionMonetizationService) |

**Total shadowed routes: 7**

### 5.2 Route Conflicts (same path, different method)

| Path | First (campaignService) | Second (advertisingNetworkService) |
|------|------------------------|------------------------------------|
| `/api/campaigns/:id/pause` | PATCH (L2403) | POST (L4930) |
| `/api/campaigns/:id/resume` | PATCH (L2413) | POST (L4940) |

Both methods are reachable — inconsistent API contract. **High risk.**

### 5.3 Duplicate Service Functions

9 functions duplicated across `campaign-service.js` and `advertising-network-service.js` (see §3.3). Each touches separate DB tables (`ad_campaigns` vs `advertising_campaigns`).

### 5.4 Duplicate Billing/Plan Endpoints (conceptual)

- `GET /api/plans` (S1, subscriptionMonetizationService) vs `GET /api/billing/plans` (M1, monetization-engine) vs `GET /api/subscription/plans` (H1, raw SQL) — **3 implementations of plan listing**.
- `POST /api/subscriptions/create` (S2) vs `POST /api/billing/subscribe` (M2) vs `POST /api/subscription/subscribe` (H3) — **3 implementations of subscription creation**.
- `GET /api/admin/revenue` (S7) vs `GET /api/billing/revenue` (M11) vs `GET /api/admin/ad-revenue` (C7) vs `GET /api/admin/ad-network/revenue` (A8) — **4 revenue endpoints**.

---

## 6. Dead Code Detection

| Artifact | Location | Status |
|----------|----------|--------|
| `featured-ads-service.js` (399 lines) | Workspace root | **DEAD** — never imported/required by server.js or any module. Contains promotion, featured-ad, and admin-notification logic that is unreachable. |
| Advertising Network campaign CRUD routes (A1–A3, A5–A7) | server.js L4865–4947 | **SHADOWED/dead at runtime** — campaignService block wins. |
| Advertising track routes (A13–A14) | server.js L5008–5028 | **SHADOWED/dead at runtime**. |
| `subscriptionMonetizationService.featureAd` route (S8) | server.js L4781–4789 | **SHADOWED** — raw SQL F1 at L800 wins. |
| `campaignService.endCampaign` | campaign-service.js L80 | Not exposed via any route (only pause/resume). Potentially dead. |
| `campaignService.markMessageSeen`, `createNotification`, `unreadNotifications`, `calculateSearchScore`, `getTrendingKeywords`, `saveSearch`, `logSearch`, `getPersonalizedFeed` | campaign-service.js L207–346 | **Scope creep** — notification & search logic embedded in campaign service, not exposed by campaign routes. |

---

## 7. Extraction Candidates

### Candidate 1: Campaign Core (`campaign-service.js`)
- **Route block:** L2366–2482 (C1–C10) + `campaign-service.js` (466 lines)
- **Extract as:** `src/modules/campaigns/campaigns-routes.js`
- **Dependencies:** `campaignService`, `auth`, `requireRole`, `pool`, `getUserSubscription`
- **Risk:** HIGH (must resolve shadowing first)

### Candidate 2: Campaign Analytics
- **Route block:** C6 (stats), C7 (revenue), C10 (priority-score) + analytics helpers in campaign-service (§3.3)
- **Extract as:** `src/modules/campaign-analytics/campaign-analytics-routes.js`
- **Dependencies:** `campaignService.getCampaignStats`, `getAdminAdRevenue`, `getAdPriorityScore`
- **Risk:** MEDIUM

### Candidate 3: Promotions & Featured Ads
- **Route block:** F1–F2 (L797–863) + S8–S11 (L4781–4821) + dead `featured-ads-service.js`
- **Extract as:** `src/modules/promotions/promotions-routes.js`
- **Dependencies:** `getUserSubscription`, raw SQL, `subscriptionMonetizationService`
- **Risk:** HIGH — must merge F1/F2 with S8 first; `featured-ads-service.js` can be either adopted or removed

### Candidate 4: Subscription & Monetization
- **Route block:** H1–H5 (L266–397, L891) + S1–S14 (L4700–4861)
- **Extract as:** `src/modules/subscriptions/subscriptions-routes.js`
- **Dependencies:** `getUserSubscription`, `getFreePlan`, `checkAdLimit`, `subscriptionMonetizationService`
- **Risk:** CRITICAL — helpers are shared across Ads/Dashboard domains

### Candidate 5: Advertising Network
- **Route block:** A4, A8–A12, A15 (L4906–5039) + `advertising-network-service.js` (425 lines)
- **Extract as:** `src/modules/advertising-network/advertising-network-routes.js`
- **Dependencies:** `advertisingNetworkService`
- **Risk:** MEDIUM — must preserve unique routes (DELETE, sponsored, premium, conversion)

### Candidate 6: Monetization Engine (already modularized)
- **File:** `monetization-engine.js` (441 lines, mounted at `/api`)
- **Status:** Already extracted. No action needed except cross-check for overlap with S-block.

---

## 8. Safe Extraction Order

> **CRITICAL PRECONDITION:** Before any extraction, resolve the shadowing by deciding which service is canonical. Recommend keeping `campaign-service.js` as canonical for campaign CRUD/analytics and `advertising-network-service.js` for sponsored/premium/conversion. Merge `subscriptionMonetizationService.featureAd` into the raw-SQL F1 block.

| Step | Action | Lines Removed | Risk |
|------|--------|---------------|------|
| 1 | Remove shadowed advertising campaign CRUD (A1–A3, A5–A7) | ~82 | LOW |
| 2 | Remove shadowed advertising track routes (A13–A14) | ~20 | LOW |
| 3 | Extract Campaign Core (C1–C10) to module | ~117 | HIGH |
| 4 | Extract Campaign Analytics (C6, C7, C10) to module | ~30 | MEDIUM |
| 5 | Merge/resolve F1/F2 vs S8; extract Promotions & Featured Ads | ~90 | HIGH |
| 6 | Extract Subscription helpers (H1–H8) to shared module | ~90 | CRITICAL |
| 7 | Extract Subscription & Monetization routes (S1–S14) | ~162 | MEDIUM |
| 8 | Extract Advertising Network unique routes (A4, A8–A12, A15) | ~90 | MEDIUM |
| 9 | Remove dead `featured-ads-service.js` (or adopt into Promotions) | — | LOW |
| 10 | Validate remaining `monetization-engine` overlap (M-block vs S-block) | — | MEDIUM |

---

## 9. Estimated Reduction

### 9.1 server.js lines removable

| Section | Lines |
|---------|-------|
| Shadowed advertising CRUD (A1–A3, A5–A7) | ~82 |
| Shadowed advertising track (A13–A14) | ~20 |
| Campaign Core (C1–C10) | ~117 |
| Campaign Analytics (C6, C7, C10) | ~30 |
| Promotions & Featured Ads (F1–F2, S8–S11) | ~90 |
| Subscription helpers (H1–H8) | ~90 |
| Subscription & Monetization routes (S1–S14) | ~162 |
| Advertising Network unique (A4, A8–A12, A15) | ~90 |
| **Total removable** | **~681** |

> Note: Some of the above (Campaign Core, Subscription routes) are *moved* to modules, not deleted. Net server.js reduction after extraction is **~592 lines** (~89 lines of shadowed duplicates are pure deletions).

### 9.2 Helper functions extractable

| Function | Source | Target Module |
|----------|--------|---------------|
| `getUserSubscription` | server.js L268 | `src/utils/subscription-helpers.js` |
| `getFreePlan` | server.js L283 | `src/utils/subscription-helpers.js` |
| `checkAdLimit` | server.js L866 | `src/utils/subscription-helpers.js` |
| `campaignService.*` (22 functions) | campaign-service.js | `src/modules/campaigns/` |
| `advertisingNetworkService.*` (21 functions) | advertising-network-service.js | `src/modules/advertising-network/` |
| `subscriptionMonetizationService.*` (16 functions) | subscription-monetization-service.js | `src/modules/subscriptions/` |
| `featured-ads-service.*` (15 functions) | featured-ads-service.js (dead) | `src/modules/promotions/` (or delete) |

**Total extractable helpers: ~80+ functions**

### 9.3 Expected server.js reduction

| Metric | Value |
|--------|-------|
| Current server.js size | 7,139 lines |
| Lines removable (moved to modules) | ~592 |
| Lines removed (pure dead/shadowed) | ~89 |
| **Expected post-extraction size** | **~6,458 lines** |
| **Expected reduction** | **~9.5%** |
| Supporting services already extracted | campaign-service (466), advertising-network-service (425), subscription-monetization-service (309), monetization-engine (441) = **1,641 lines outside server.js** |

---

## 10. Recommendation

**PROCEED WITH EXTRACTION (Phase 8.8), but resolve shadowing conflicts first.**

The Campaign & Marketing domain is the **highest-risk remaining domain** in `server.js` due to:
1. **7 shadowed routes** — silent dead code that will diverge from the live implementation.
2. **2 HTTP-method route conflicts** (`pause`/`resume` as both PATCH and POST) — ambiguous API contract.
3. **3 parallel plan/subscription implementations** — will drift and cause inconsistent billing behavior.
4. **1 dead service** (`featured-ads-service.js`, 399 lines) — should be adopted or deleted.

**Recommended actions (in order):**
1. **Decide canonical service** — keep `campaign-service.js` for campaign CRUD+analytics; keep `advertising-network-service.js` solely for sponsored/premium/conversion. Merge the two `trackImpression`/`trackClick` implementations.
2. **Resolve F1 vs S8** — consolidate `POST /api/ads/:id/feature` into one handler (recommend the `subscriptionMonetizationService.featureAd` version, which is more robust).
3. **Extract shared subscription helpers** (`getUserSubscription`, `getFreePlan`, `checkAdLimit`) into `src/utils/` first — they are CRITICAL shared dependencies.
4. **Extract domains in the order in §8** — Campaign Core → Analytics → Promotions → Subscriptions → Advertising Network.
5. **Delete or adopt `featured-ads-service.js`** — it is unreachable dead code with promotion logic that overlaps the Campaign domain.
6. **Add a duplicate-route guard** to CI — a simple script scanning for duplicate `app.<method>("<path>"` registrations would have caught all 7 shadowed routes.

**Estimated effort:** 2–3 focused sessions. **Zero risk to production** if extraction follows the order in §8 and shadowing is resolved *before* moving routes.

---

*This document is an audit only. No code, routes, database schema, payment, verification, or enterprise logic was modified.*