# CAMPAIGN CONFLICT RESOLUTION AUDIT

**Phase:** 8.7.1 — Campaign Conflict Resolution Audit (AUDIT ONLY)
**Type:** Read-only analysis. Zero code, route, file, schema, payment, or extraction changes.
**Date:** 2026-08-10
**Predecessor:** `CAMPAIGNS_DOMAIN_AUDIT.md` (Phase 8.7)
**Scope:** Resolve the architectural conflicts discovered in Phase 8.7 before any extraction occurs.

---

## 1. Executive Summary

This audit resolves the conflicts identified in Phase 8.7 by examining the **actual runtime implementations** of the shadowed routes, the conflicting pause/resume endpoints, the duplicated campaign services, the shared subscription helpers, and the overlapping monetization stack.

**Critical discovery beyond Phase 8.7:** Both `campaign-service.js` and `advertising-network-service.js` operate on the **SAME SQLite database** (`adsmarket.db`) via two different access patterns (`pool.query` wrapper vs `db.prepare` raw). They write to the **SAME `campaigns` table but with different column schemas**. The `campaign-service` (first-registered, live) writes `(ad_id, cpc, cpm, end_date)`; the shadowed `advertising-network-service` would write `(daily_budget, spent)`. This is a **data-integrity time bomb**: if the shadowed routes were ever un-shadowed, the second INSERT would fail with a missing-column error.

The monetization stack has **multiple competing schema definitions** for `subscription_plans`, `payments`, and `invoices`, and **3 parallel subscription-lifecycle implementations**: (1) `subscription-monetization-service.js` (S-routes), (2) `monetization-engine.js` (M-routes `/billing/*`), (3) raw server.js helpers (H-routes `/api/subscription/*`).

**Verdict: The domain is NOT extraction-ready.** Conflicts must be resolved first. The cleanup roadmap (§9) provides a safe, ordered path.

---

## 2. Shadowed Route Analysis

### 2.1 Registration Order & Active Determination

Express routes match **first-in-first-wins**. The `campaignService` block (L2366–2482) is registered **before** the `advertisingNetworkService` block (L4863–5039). Therefore the `campaignService` handlers are **ACTIVE** and the `advertisingNetworkService` handlers for identical paths are **DEAD (shadowed)**.

### 2.2 The 7 Shadowed Routes

| # | Path | Method | Active (LIVE) | Dead (SHADOWED) | Removal Safety |
|---|------|--------|----------------|-----------------|----------------|
| S1 | `/api/campaigns` | POST | L2370 `campaignService.createCampaign` | L4866 `advertisingNetworkService.createCampaign` | **SAFE** — live uses campaignService; shadowed never runs. BUT shadowed uses `daily_budget` column absent from live schema. |
| S2 | `/api/campaigns` | GET | L2423 `campaignService.getCampaigns` | L4886 `advertisingNetworkService.getCampaigns` | **SAFE** — live uses campaignService; shadowed reads same `campaigns` table. |
| S3 | `/api/campaigns/:id` | PUT | L2393 `campaignService.updateCampaign` | L4897 `advertisingNetworkService.updateCampaign` | **SAFE** — live write path; shadowed never runs. |
| S4 | `/api/campaigns/:id/stats` | GET | L2435 `campaignService.getCampaignStats` | L4917 `advertisingNetworkService.getCampaignStats` | **SAFE** — live reads `campaign_analytics`; shadowed reads `ad_performance` (different table). |
| S5 | `/api/campaigns/:id/track-impression` | POST | L2455 `campaignService.trackImpression` | L5009 `advertisingNetworkService.trackImpression` | **RISKY** — live writes `campaign_analytics`; shadowed writes `ad_impressions` + `campaigns.impressions`. Different analytics model. |
| S6 | `/api/campaigns/:id/track-click` | POST | L2465 `campaignService.trackClick` | L5020 `advertisingNetworkService.trackClick` | **RISKY** — live writes `campaign_analytics`; shadowed writes `ad_clicks` + `ad_performance`. Different analytics model. |
| S7 | `/api/ads/:id/feature` | POST | L800 raw SQL + `getUserSubscription` | L4782 `subscriptionMonetizationService.featureAd` | **RISKY** — live does raw SQL on `ads.is_featured`; shadowed uses `featured_ads` table. Different storage model. |

### 2.3 Storage Model Divergence (Critical)

| Shadowed Pair | Live writes to | Shadowed writes to | Conflict |
|---------------|----------------|--------------------|----------|
| S1 (createCampaign) | `campaigns` (ad_id, cpc, cpm, end_date) | `campaigns` (daily_budget, spent) | **Same table, different columns — INSERT would fail if un-shadowed** |
| S4 (stats) | `campaign_analytics` | `ad_performance` | Different tables |
| S5 (track-impression) | `campaign_analytics` | `ad_impressions` + `campaigns.impressions` | Different analytics model |
| S6 (track-click) | `campaign_analytics` | `ad_clicks` + `ad_performance` | Different analytics model |
| S7 (feature) | `ads.is_featured` (boolean) | `featured_ads` (table) | Different storage model |

### 2.4 Removal Safety Summary

- **Safe to remove (pure dead, no data loss):** S2, S3, S4 shadowed handlers.
- **Risky to remove (data-model divergence):** S1, S5, S6, S7 shadowed handlers — because the shadowed logic operates on **different tables/columns** that may still be populated by other code paths (e.g. `ad_impressions`, `ad_clicks`, `ad_performance`, `featured_ads` tables are written by `advertisement-engine.js` and `featured-ads-service` logic). Removing the shadowed handlers is safe *only if* those tables are confirmed unused elsewhere.

---

## 3. Route Conflict Analysis

### 3.1 Pause Campaign — PATCH vs POST

| Method | Path | Line | Handler | Active? |
|--------|------|------|---------|---------|
| **PATCH** | `/api/campaigns/:id/pause` | L2403 | `campaignService.pauseCampaign(campaignId, advertiserId)` | **YES** |
| **POST** | `/api/campaigns/:id/pause` | L4930 | `advertisingNetworkService.pauseCampaign(campaignId)` | **YES** (different method, both reachable) |

**Conflict:** Both methods are reachable with different signatures:
- PATCH passes `advertiserId` (ownership check) — **secure**
- POST passes only `campaignId` (no ownership check) — **insecure**

### 3.2 Resume Campaign — PATCH vs POST

| Method | Path | Line | Handler | Active? |
|--------|------|------|---------|---------|
| **PATCH** | `/api/campaigns/:id/resume` | L2413 | `campaignService.resumeCampaign(campaignId, advertiserId)` | **YES** |
| **POST** | `/api/campaigns/:id/resume` | L4940 | `advertisingNetworkService.resumeCampaign(campaignId)` | **YES** (different method, both reachable) |

**Same conflict:** PATCH has ownership check; POST does not.

### 3.3 Canonical API Recommendation

**Recommendation: Adopt PATCH as the canonical method for both pause and resume.**

Rationale:
1. **PATCH is semantically correct** — a partial update of the campaign's status field.
2. **PATCH includes ownership verification** (`advertiserId`) — the POST versions are **insecure** (any authenticated user could pause/resume any campaign by ID).
3. **PREVENTIVE SECURITY ISSUE:** The unauthenticated POST `/api/campaigns/:id/pause` and `/resume` (L4930, L4940) are **an authorization vulnerability** — they lack the `advertiserId` ownership check that the PATCH versions have.

**Canonical contract:**
- `PATCH /api/campaigns/:id/pause` → `campaignService.pauseCampaign(id, advertiserId)` (ownership-enforced)
- `PATCH /api/campaigns/:id/resume` → `campaignService.resumeCampaign(id, advertiserId)` (ownership-enforced)
- **Remove** the POST variants (or if backward-compat needed, delegate to the ownership-checked service).

---

## 4. Service Ownership Matrix

### 4.1 Campaign Domain Services

| Service | DB Access | Tables Owned | Responsibility | Status |
|---------|-----------|--------------|----------------|--------|
| `campaign-service.js` (466 lines) | `pool.query` (wrapper) | `campaigns`, `campaign_analytics` | Campaign CRUD, CPC/CPM tracking, priority score, analytics | **CANONICAL (campaign core)** |
| `advertising-network-service.js` (425 lines) | `db.prepare` (raw) | `campaigns` (conflict), `campaign_ads`, `sponsored_ads`, `premium_ads`, `ad_impressions`, `ad_clicks`, `ad_conversions`, `ad_performance` | Ad network, sponsored/premium ads, conversion tracking | **CANONICAL (ad network)** — but shares `campaigns` table |
| `subscription-monetization-service.js` (309 lines) | `db.prepare` (raw) | `subscription_plans`, `subscriptions`, `user_subscriptions`, `payments`, `invoices`, `coupons`, `featured_ads`, `pinned_ads` | Subscription plans, feature/pin ads, coupons, invoices | **CANONICAL (subscription monetization)** |
| `monetization-engine.js` (441 lines) | `db.exec`/`db.prepare` (raw) | `subscription_plans` (creates), `entitlements`, `subscriptions`, `subscription_history`, `billing_audit_logs`, `invoices`, `payments`, `refunds`, `coupons`, `ledger_accounts`, `ledger_entries`, `payment_gateways` | Billing engine, entitlements, ledger, renewals | **OVERLAPS** subscription-monetization-service |
| `featured-ads-service.js` (399 lines) | — | (never imported) | Promotions, feature ads, admin notifications | **DEAD** |
| `payment-service.js` (281 lines) | `db.query` (wrapper) | `subscription_plans`, `payments`, `invoices` | Payment processing | **OVERLAPS** |
| `billing-api.js` (1093 lines) | `pool.query` (wrapper) | `webhooks`, `subscription_plans`, `payments`, etc. | Billing webhooks, plans, payments | **OVERLAPS** |
| `payment-financial-platform.js` | `db` (raw) | `payments`, `invoices`, `refunds`, `payouts`, `fraud`, `ledger` | Payments orchestration, ledger, refunds, payouts | **OVERLAPS** |

### 4.2 Ownership Boundary Issues

| Table | Claimed By | Conflict |
|-------|-----------|----------|
| `campaigns` | campaign-service + advertising-network-service | **Two different schemas on same table** |
| `subscription_plans` | subscription-monetization-service + monetization-engine + payment-service + billing-api | **4 competing schema definitions** |
| `payments` | subscription-monetization-service + monetization-engine + payment-service + billing-api + payment-financial-platform | **5 competing schema definitions** |
| `invoices` | subscription-monetization-service + monetization-engine + payment-service + billing-api + payment-financial-platform | **5 competing schema definitions** |
| `coupons` | subscription-monetization-service + monetization-engine | **2 competing schema definitions** |

---

## 5. Duplicate Function Matrix

### 5.1 campaign-service vs advertising-network-service

| Function | campaign-service | advertising-network-service | Canonical | Notes |
|----------|------------------|------------------------------|-----------|-------|
| `createCampaign` | L8 (pool.query, ad_id, cpc/cpm/end_date) | L5 (db.prepare, daily_budget) | **campaign-service** | Live route uses this; different schema |
| `getCampaigns` | L96 (advertiserId filter, status filter) | L30 (advertiserId only) | **campaign-service** | More feature-rich (status filter) |
| `updateCampaign` | L24 (ownership check) | L50 (no ownership check) | **campaign-service** | **Security**: advertising version lacks ownership |
| `pauseCampaign` | L48 (ownership check) | L73 (no ownership check) | **campaign-service** | **Security**: advertising version lacks ownership |
| `resumeCampaign` | L64 (ownership check) | L79 (no ownership check) | **campaign-service** | **Security**: advertising version lacks ownership |
| `trackImpression` | L130 (campaign_analytics) | L199 (ad_impressions) | **campaign-service** (for campaign analytics) | Both write different tables |
| `trackClick` | L166 (campaign_analytics) | L260 (ad_clicks + ad_performance) | **campaign-service** (for campaign analytics) | Both write different tables |
| `getCampaignStats` | L447 (campaign_analytics) | L373 (ad_performance) | **campaign-service** (for campaign stats) | Different analytics source |
| `getAdminAdRevenue` | L481 (campaigns.spent sum) | L416 (ad_performance + ad_conversions) | Split | Different revenue model |
| `deleteCampaign` | ✗ | L67 | **advertising-network-service** | Only DELETE implementation |
| `endCampaign` | L80 | ✗ | **campaign-service** | Only end implementation |
| `getAdPriorityScore` | L398 | ✗ | **campaign-service** | Priority score only here |
| `createSponsoredAd` | ✗ | L114 | **advertising-network-service** | Sponsored ads only here |
| `createPremiumAd` | ✗ | L156 | **advertising-network-service** | Premium ads only here |
| `trackConversion` | ✗ | L325 | **advertising-network-service** | Conversion only here |

### 5.2 Subscription Lifecycle (3 parallel implementations)

| Responsibility | subscription-monetization-service | monetization-engine | server.js raw helpers |
|----------------|-----------------------------------|---------------------|----------------------|
| List plans | S1 `getPlans` (L4703) | M1 `/billing/plans` | H1 `/api/subscription/plans` |
| Create subscription | S2 `createSubscription` (L4713) | M2 `/billing/subscribe` | H3 `/api/subscription/subscribe` |
| Cancel subscription | S4 `cancelSubscription` (L4742) | M3 `/billing/cancel` | H4 `/api/cancel-subscription` |
| Payment history | S6 `getPaymentHistory` (L4762) | M5/M7 invoices/payments | — |
| Admin revenue | S7 `getAdminRevenue` (L4772) | M11 `/billing/revenue` | C7 `/api/admin/ad-revenue` |
| Feature ad | S8 `featureAd` (L4782) | — | F1 raw SQL (L800) |
| Coupons | S12/S13 `createCoupon`/`getCoupons` | coupons (in engine) | — |

---

## 6. Subscription Helper Usage Graph

### 6.1 `getUserSubscription(userId)` — Defined L269

```
getUserSubscription (L269)
├── L304  → GET /api/subscription/my (H2)
├── L699  → (ads/subscription context — GET /api/subscription/usage-like)
├── L812  → POST /api/ads/:id/feature (F1)
├── L867  → checkAdLimit (H8)
└── L893  → GET /api/subscription/usage (H5)
```

**6 uses total** (1 definition + 5 call sites). Cross-domain: Ads (F1), Subscription (H2, H5), Campaign/Ad-limit (H8).

### 6.2 `getFreePlan()` — Defined L284

```
getFreePlan (L284)
├── L306  → GET /api/subscription/my (H2)
├── L530  → (subscription/plan context)
├── L701  → (ads/subscription context)
├── L868  → checkAdLimit (H8)
└── L894  → GET /api/subscription/usage (H5)
```

**6 uses total** (1 definition + 5 call sites). Cross-domain: Ads, Subscription, Campaign/Ad-limit.

### 6.3 `checkAdLimit(userId)` — Defined L866

```
checkAdLimit (L866)
├── L867  → getUserSubscription (internal)
├── L868  → getFreePlan (internal)
└── L3506 → Ads creation route (POST /api/ads or similar)
```

**2 uses total** (1 definition + 1 external call at L3506). Consumed by the **Ads domain** (ads creation).

### 6.4 Helper Dependency Graph

```
                  ┌─────────────────────────────────────┐
                  │       server.js (in-file helpers)   │
                  └─────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
     ┌──────────────┐  ┌─────────────┐  ┌──────────────┐
     │getUserSub    │  │getFreePlan  │  │checkAdLimit  │
     │scription     │  │             │  │              │
     └──────────────┘  └─────────────┘  └──────────────┘
              │               │               │
              └───────┬───────┘               │
                      ▼                       ▼
              ┌──────────────┐        ┌──────────────┐
              │  Ads domain  │        │ Campaign/Ad  │
              │  (F1, usage) │        │ limit (L3506)│
              └──────────────┘        └──────────────┘
```

**Extraction constraint:** These 3 helpers are shared across Ads, Subscription, and Campaign domains. They MUST be extracted to a shared module (`src/utils/subscription-helpers.js`) BEFORE campaign/subscription route extraction, or the extraction will break the Ads route at L3506.

---

## 7. Monetization Architecture Review

### 7.1 Storage Backend

All monetization modules use the **same SQLite `adsmarket.db`** but through two access patterns:
- `pool.query` (PostgreSQL-compat wrapper) — used by `payment-service.js`, `billing-api.js`, `campaign-service.js`, and server.js raw routes
- `db.prepare`/`db.exec` (raw better-sqlite3) — used by `subscription-monetization-service.js`, `advertising-network-service.js`, `monetization-engine.js`, `payment-financial-platform.js`

### 7.2 Ownership Boundaries

| Concern | Canonical Owner | Overlapping Modules |
|---------|----------------|---------------------|
| Subscription lifecycle (create/cancel/renew) | **subscription-monetization-service** (S-routes) | monetization-engine (M-routes), server.js raw helpers (H-routes) |
| Billing (invoices, payments, refunds) | **payment-financial-platform** (mounted, richest) | monetization-engine, payment-service, billing-api |
| Plan management | **subscription-monetization-service** (getPlans) | monetization-engine (billing/plans), server.js (subscription/plans) |
| Coupons | **subscription-monetization-service** (S12/S13) | monetization-engine (coupons) |
| Featured/pinned ads | **subscription-monetization-service** (S8–S11) | server.js raw SQL (F1/F2) |
| Ledger/entitlements/renewals | **monetization-engine** (unique) | — |
| Payment gateway orchestration | **payment-financial-platform** (unique) | — |
| Ad network (sponsored/premium) | **advertising-network-service** | — (unique) |

### 7.3 Consolidation Opportunities

1. **Subscription lifecycle** — consolidate S-routes (subscription-monetization-service) as canonical; deprecate M2/M3 `/billing/subscribe|cancel` and H3/H4 `/api/subscription/subscribe|cancel-subscription`.
2. **Plan listing** — consolidate to ONE endpoint. Recommend `GET /api/plans` (S1) as canonical; remove/alias M1 `/billing/plans` and H1 `/api/subscription/plans`.
3. **Payments/invoices** — consolidate to `payment-financial-platform` (richest, has ledger/refunds/payouts/fraud). Deprecate the overlapping payment/invoice tables in subscription-monetization-service and monetization-engine.
4. **Campaigns table** — the single most dangerous conflict. `campaign-service` and `advertising-network-service` both write to `campaigns` with different schemas. **Must unify** — recommend campaign-service schema (with `cpc/cpm/end_date`) as canonical, and add `daily_budget` as an optional column if the ad-network needs it.

---

## 8. Canonical Service Recommendations

### 8.1 Canonical Service Matrix

| Responsibility | **CANONICAL** | **DUPLICATE (deprecate)** | **DEAD (remove)** |
|----------------|---------------|---------------------------|-------------------|
| Campaign CRUD | `campaign-service.js` (L2370–2482) | `advertising-network-service.js` campaign fns (A1–A3, A5–A7) | — |
| Campaign analytics (stats, revenue, priority) | `campaign-service.js` (getCampaignStats, getAdminAdRevenue, getAdPriorityScore) | `advertising-network-service.js` (getCampaignStats, getAdminAdRevenue) | — |
| Campaign track (impression, click) | `campaign-service.js` (campaign_analytics model) | `advertising-network-service.js` (ad_impressions/ad_clicks model) | — |
| Campaign delete | `advertising-network-service.js` (L4907) | — | — (only impl) |
| Sponsored/Premium ads | `advertising-network-service.js` (sponsored_ads, premium_ads) | — | — |
| Conversion tracking | `advertising-network-service.js` (ad_conversions) | — | — |
| Subscription lifecycle | `subscription-monetization-service.js` (S1–S7) | `monetization-engine.js` (M2/M3), server.js (H2–H4) | — |
| Featured/Pinned ads | `subscription-monetization-service.js` (S8–S11) | server.js raw SQL (F1/F2) | — |
| Coupons | `subscription-monetization-service.js` (S12/S13) | `monetization-engine.js` (coupons) | — |
| Billing/ledger/refunds/payouts | `payment-financial-platform.js` | `monetization-engine.js`, `payment-service.js`, `billing-api.js` (partial) | — |
| Promotions | — | — | `featured-ads-service.js` (never imported) |

---

## 9. Cleanup Roadmap (ordered by safety)

> **Precondition:** All steps below are AUDIT recommendations. No code is to be changed until Phase 8.8 (extraction) is explicitly approved.

| Step | Action | Risk | Rationale |
|------|--------|------|-----------|
| **1** | **Resolve `campaigns` table schema conflict** — decide canonical schema (campaign-service: `ad_id, cpc, cpm, end_date`). Add `daily_budget` as optional column if ad-network requires it. | CRITICAL | Two services write same table with different columns. Data-integrity time bomb. |
| **2** | **Remove shadowed `campaignService`-duplicate routes** (S2, S3, S4 dead handlers) — safe removal, no data loss. | LOW | Pure dead route code. |
| **3** | **Resolve pause/resume conflict** — keep PATCH (ownership-checked). Deprecate/remove POST variants (L4930, L4940). **Security fix** — POST lacks ownership check. | HIGH (security) | PATCH is canonical; POST is an authorization vulnerability. |
| **4** | **Resolve `/api/ads/:id/feature`** — consolidate F1 (raw SQL) + S8 (subscriptionMonetizationService) into ONE. Recommend `subscriptionMonetizationService.featureAd` (more robust, uses `featured_ads` table). | HIGH | Two storage models (`ads.is_featured` vs `featured_ads` table). |
| **5** | **Extract shared subscription helpers** (`getUserSubscription`, `getFreePlan`, `checkAdLimit`) to `src/utils/subscription-helpers.js`. | CRITICAL | Shared across Ads (L3506), Subscription, Campaign. Must precede route extraction. |
| **6** | **Consolidate subscription lifecycle** — keep S-routes (subscription-monetization-service) as canonical; deprecate M2/M3 and H2–H4. | MEDIUM | 3 parallel implementations. |
| **7** | **Consolidate plan listing** — keep `GET /api/plans` (S1) canonical; deprecate M1 `/billing/plans` and H1 `/api/subscription/plans`. | MEDIUM | 3 plan endpoints. |
| **8** | **Consolidate payments/invoices** — keep `payment-financial-platform` canonical; deprecate payment/invoice tables in subscription-monetization-service and monetization-engine. | MEDIUM | 5 competing schema definitions. |
| **9** | **Remove dead `featured-ads-service.js`** (or adopt into promotions module). | LOW | Never imported. |
| **10** | **Add CI duplicate-route guard** — script scanning for duplicate `app.<method>("<path>"` registrations. | LOW | Would have caught all 7 shadowed routes. |

---

## 10. Risk Assessment

| Risk | Severity | Impact | Mitigation |
|------|----------|--------|------------|
| `campaigns` table dual-schema | **CRITICAL** | Data corruption/INSERT failure if shadowed routes un-shadowed | Step 1: unify schema |
| Pause/resume POST without ownership check | **HIGH (security)** | Any auth user can pause/resume any campaign | Step 3: remove POST variants |
| `/api/ads/:id/feature` dual-storage | **HIGH** | Featured status in two places (`ads.is_featured` + `featured_ads` table) | Step 4: consolidate |
| Shared helpers extracted too early/late | **CRITICAL** | Breaks Ads route L3506 | Step 5: extract to shared module first |
| 3 parallel subscription implementations | **MEDIUM** | Inconsistent billing behavior | Steps 6–7: consolidate |
| 5 competing payment/invoice schemas | **MEDIUM** | Data inconsistency across payment paths | Step 8: consolidate |
| Dead `featured-ads-service.js` | **LOW** | Unreachable code, maintenance burden | Step 9: remove |
| Shadowed track routes (S5/S6) | **MEDIUM** | Analytics split across `campaign_analytics` and `ad_impressions`/`ad_clicks` | Step 2 + analytics consolidation |

---

## 11. Extraction Readiness Verdict

**NOT READY FOR EXTRACTION.**

The Campaign & Marketing domain is safe to extract **only after** the following conflicts are resolved:

1. **MANDATORY (blocking):** `campaigns` table schema unification (Step 1).
2. **MANDATORY (security):** Pause/resume POST route removal (Step 3).
3. **MANDATORY:** `/api/ads/:id/feature` consolidation (Step 4).
4. **MANDATORY:** Shared subscription helper extraction to `src/utils/` (Step 5).
5. **RECOMMENDED:** Subscription lifecycle and payment consolidation (Steps 6–8).

If Steps 1–5 are completed, the extraction plan from Phase 8.7 (`CAMPAIGNS_DOMAIN_AUDIT.md` §8) becomes safe to execute. Expected reduction: **~592 lines** from server.js (unchanged from Phase 8.7 estimate).

**Recommendation:** Proceed with a dedicated **Phase 8.8 — Conflict Remediation** (code changes) that executes Steps 1–5 in order, then re-run this audit to confirm readiness before extraction.

---

*This document is an audit only. No code, routes, files, database schema, payment, verification, or extraction changes were made.*