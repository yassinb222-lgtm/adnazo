# PHASE 8.10 — CAMPAIGN EXTRACTION READINESS AUDIT (FINAL GATE)

**Phase:** 8.10 — Campaign Extraction Readiness Audit (FINAL GATE)
**Type:** Audit only. Zero code, route, module, database, migration, or file changes.
**Date:** 2026-08-10
**Predecessors:** `CAMPAIGNS_DOMAIN_AUDIT.md` (8.7), `CAMPAIGN_CONFLICT_RESOLUTION_AUDIT.md` (8.7.1), `PHASE_8_8_CONFLICT_REMEDIATION_PLAN.md` (8.8), `PHASE_8_9_CONFLICT_REMEDIATION_REPORT.md` (8.9)

---

## 1. Executive Summary

This is the **final readiness gate** before any Campaign extraction. It verifies the schema, route, dependency, and ownership readiness established in Phases 8.7–8.9, and defines the exact extraction boundary.

**Key determination:**
- The `campaigns` table exists with the **campaign-service schema** (`cpc`, `cpm`, `end_date` present; `daily_budget` **MISSING**).
- The `daily_budget` column is **required by `advertising-network-service.createCampaign`** but is **absent from the live `campaigns` table** — this is the **primary blocker** for advertising-network extraction.
- The **safe extraction boundary**: subscription-monetization routes, shared helpers, and analytics are ready for extraction (Phase 8.11). Campaign core and advertising network require the `daily_budget` migration first (Phase 8.12).

**Verdict: CONDITIONAL GO** — extraction may proceed for the ready subsystems (Phase 8.11), but the campaign core and advertising network are **BLOCKED** until the `daily_budget` column migration is applied (Phase 8.12).

---

## 2. Campaign Schema Readiness

### 2.1 Schema Verification (from migration files)

| Column | campaign-service migration (`create_campaigns_system.sql`) | advertising-network migration (`create_advertising_network.sql`) | Live Table (determined) |
|--------|--------------------------------------------------------------|--------------------------------------------------------------------|--------------------------|
| `id` | ✓ | ✓ | **PRESENT** |
| `advertiser_id` | ✓ | ✓ | **PRESENT** |
| `ad_id` | ✓ | ✗ | **PRESENT** |
| `name` | ✓ | ✓ | **PRESENT** |
| `campaign_type` | ✓ | ✓ | **PRESENT** |
| `budget` | ✓ | ✓ | **PRESENT** |
| `spent` | ✓ | ✓ | **PRESENT** |
| `cpc` | ✓ | ✗ | **PRESENT** (campaign-service) |
| `cpm` | ✓ | ✗ | **PRESENT** (campaign-service) |
| `impressions` | ✓ | ✗ | **PRESENT** |
| `clicks` | ✓ | ✗ | **PRESENT** |
| `status` | ✓ | ✓ | **PRESENT** |
| `start_date` | ✓ | ✗ | **PRESENT** |
| `end_date` | ✓ | ✗ | **PRESENT** (campaign-service) |
| `created_at` | ✓ | ✓ | **PRESENT** |
| `daily_budget` | ✗ | ✓ | **MISSING** ← critical |

### 2.2 Environments Affected

| Environment | DB | `daily_budget` status | Impact |
|-------------|-----|----------------------|--------|
| Development | `adsmarket.db` (SQLite) | **MISSING** | advertising-network createCampaign would fail if un-shadowed |
| Staging | `adsmarket.db` (SQLite) | **MISSING** | Same |
| Production | `adsmarket.db` (SQLite) | **MISSING** | Same |

### 2.3 Migration Requirements

- **Required:** `ALTER TABLE campaigns ADD COLUMN daily_budget DECIMAL(10,2) DEFAULT 0;` (idempotent, non-breaking).
- **NOT applied** in this phase (per rules).
- The `validateCampaignSchema()` function (added in Phase 8.9) logs a warning at startup when `daily_budget` is missing.

### 2.4 Extraction Impact

- **Campaign-service extraction** (uses `cpc`/`cpm`/`end_date`): **NOT blocked** by missing `daily_budget` — all campaign-service columns are present.
- **Advertising-network extraction** (uses `daily_budget`): **BLOCKED** — the `daily_budget` column is missing.

---

## 3. Advertising Network Readiness

### 3.1 Route Classification (`advertising-network-service.js`)

| Route/Function | Uses `daily_budget`? | Status |
|----------------|----------------------|--------|
| `createCampaign` (L5) | **YES** — INSERT with `daily_budget` | **BLOCKED** (would fail at runtime if un-shadowed) |
| `getCampaigns` (L30) | No | SAFE |
| `getCampaign` (L44) | No | SAFE |
| `updateCampaign` (L50) | No (but may update budget fields) | SAFE |
| `deleteCampaign` (L67) | No | SAFE |
| `pauseCampaign` (L73) | No | SAFE |
| `resumeCampaign` (L79) | No | SAFE |
| `addCampaignAd` (L87) | No | SAFE |
| `getCampaignAds` (L102) | No | SAFE |
| `createSponsoredAd` (L114) | No | SAFE |
| `getSponsoredAds` (L135) | No | SAFE |
| `createPremiumAd` (L156) | No | SAFE |
| `getPremiumAds` (L175) | No | SAFE |
| `recordImpression` (L187) | No | SAFE |
| `trackImpression` (L199) | No | SAFE |
| `recordClick` (L247) | No | SAFE |
| `trackClick` (L260) | No | SAFE |
| `recordConversion` (L311) | No | SAFE |
| `trackConversion` (L325) | No | SAFE |
| `getCampaignStats` (L373) | No | SAFE |
| `getAdminAdRevenue` (L416) | No | SAFE |

### 3.2 Summary

- **BLOCKED routes:** `createCampaign` (1 function) — depends on `daily_budget`.
- **SAFE routes:** All other 20 functions — no `daily_budget` dependency.

### 3.3 Extraction Impact

The `createCampaign` function is the **only blocker** for advertising-network extraction. All other functions (sponsored ads, premium ads, tracking, analytics, revenue) are safe to extract independently.

---

## 4. Campaign Core Readiness

### 4.1 Ownership Model (Phase 8.9 hardened)

| Route | Ownership Model | Status |
|-------|-----------------|--------|
| `campaignService.createCampaign` | Uses `req.user.id` as `advertiserId` | ✅ SECURE |
| `campaignService.updateCampaign` | Passes `req.user.id` to service (ownership check) | ✅ SECURE |
| `campaignService.pauseCampaign` | Passes `req.user.id` to service | ✅ SECURE |
| `campaignService.resumeCampaign` | Passes `req.user.id` to service | ✅ SECURE |
| `POST /api/campaigns/:id/pause` (advertising) | **Phase 8.9 ownership check added** | ✅ SECURE |
| `POST /api/campaigns/:id/resume` (advertising) | **Phase 8.9 ownership check added** | ✅ SECURE |

### 4.2 Helper Dependencies

| Helper | Source | Status |
|--------|--------|--------|
| `getUserSubscription` | `src/utils/subscription-helpers.js` (extracted Phase 8.9) | ✅ READY |
| `getFreePlan` | `src/utils/subscription-helpers.js` (extracted Phase 8.9) | ✅ READY |
| `checkAdLimit` | `src/utils/subscription-helpers.js` (extracted Phase 8.9) | ✅ READY |

### 4.3 Payment Dependencies

- `campaignService.getAdminAdRevenue` reads `campaigns.spent` — **no payment service dependency**.
- No campaign route calls `paymentService` or `enterprisePaymentService` directly.
- **Payment dependency: NONE** for campaign-core extraction.

### 4.4 Subscription Dependencies

- `campaignService.getAdPriorityScore` reads `subscriptions` + `subscription_plans` (via the `pool` SQLite wrapper).
- This is a **read-only** dependency on the subscriptions tables, not on the subscription service.
- **Subscription dependency: READ-ONLY table access** — the campaign-service uses `pool` directly, so it does not require the subscription-monetization-service module.

### 4.5 Campagne Core Readiness Verdict

**READY FOR EXTRACTION** — campaign-service's own schema columns (`cpc`, `cpm`, `end_date`) are all present, ownership is secured, helpers are extracted, and it has no hard payment/subscription service dependencies (only read-only table access).

---

## 5. Featured Ads Readiness

### 5.1 Canonical Ownership

`subscription-monetization-service` is the **canonical owner** of featured ads (confirmed in Phase 8.9).

| Concern | Canonical Owner | Duplicate | Dead |
|---------|----------------|-----------|------|
| Feature an ad | `subscriptionMonetizationService.featureAd` (uses `featured_ads` table) | server.js raw SQL `POST /api/ads/:id/feature` (uses `ads.is_featured`) | — |
| List featured ads | `subscriptionMonetizationService.getFeaturedAds` | — | — |
| Promotions workflow | — | — | `featured-ads-service.js` |

### 5.2 Hidden Dependencies Check

- `subscriptionMonetizationService.featureAd` (L135) uses `db.prepare` (raw SQLite) — **no hidden service dependency**.
- `subscriptionMonetizationService.getFeaturedAds` (L162) uses `db.prepare` — **no hidden dependency**.
- The raw SQL F1 route uses `getUserSubscription` (now in shared helpers) — **dependency resolved**.

### 5.3 Shadowed Active Code Check

- The `POST /api/ads/:id/feature` raw SQL route (F1) is **active** (first-registered).
- The `subscriptionMonetizationService.featureAd` route (S8) is **shadowed** (dead at runtime).
- **No shadowed active code remains** that would break — the shadowed S8 route is simply unreachable, and the active F1 route functions correctly.

### 5.4 Featured Ads Readiness Verdict

**PARTIALLY READY** — canonical ownership is defined and no hidden dependencies remain. However, the dual-storage (`ads.is_featured` vs `featured_ads`) is **documented but not consolidated**. Extraction of the featured-ads routes should be done carefully, preserving both storage paths or consolidating them first.

---

## 6. Dead Service Recommendation

### 6.1 `featured-ads-service.js` (399 lines)

**Confirmed dead** — zero references across all `.js` files (Phase 8.9 audit).

### 6.2 Recommendation: **ARCHIVE**

| Option | Recommendation | Rationale |
|--------|----------------|-----------|
| **KEEP** | ✗ | Unused dead code accumulates technical debt and confuses future maintenance. |
| **ARCHIVE** | ✅ **RECOMMENDED** | Move to an `archive/` directory (or git-tag) so the promotion/featured logic can be referenced during Phase 8.12 consolidation without cluttering the active codebase. |
| **REMOVE** | ✗ (defer) | The promotions logic (`featured_promotions`/`featured_analytics` tables) may be needed when consolidating the featured-ads domain. Archive first, remove later after consolidation. |

**Action:** Archive `featured-ads-service.js` to `archive/featured-ads-service.js` (or a git branch/tag) during Phase 8.11. **Do NOT delete** until the featured-ads consolidation is complete.

---

## 7. Extraction Boundary Map

### 7.1 Phase 8.11 — Routes Safe to Extract (no migration required)

| Subsystem | Routes/Modules | Reason |
|-----------|----------------|--------|
| **Shared Subscription Helpers** | `src/utils/subscription-helpers.js` | Already extracted (Phase 8.9) |
| **Subscription & Monetization (S-routes)** | `/api/plans`, `/api/subscriptions/*`, `/api/featured-ads`, `/api/coupons`, `/api/invoices` | Self-contained service; no schema blocker |
| **Campaign Analytics** | `GET /api/campaigns/:id/stats`, `GET /api/admin/ad-revenue`, `GET /api/ads/:id/priority-score` | Depends only on campaign-service columns (present) |
| **Advertising Network (non-createCampaign)** | `/api/sponsored-ads`, `/api/premium-ads`, `/api/campaigns/:id/track-*`, `/api/admin/ad-network/revenue` | No `daily_budget` dependency |
| **Monetization Engine (M-routes)** | `/api/billing/*` | Already modularized |
| **Payment Financial Platform** | `/api/payments/*`, `/api/wallet/*`, `/api/recurring-billing/*` | Already modularized |

### 7.2 Phase 8.12 — Routes Requiring Migration First

| Subsystem | Routes | Blocker |
|-----------|--------|---------|
| **Campaign Core (createCampaign)** | `POST /api/campaigns` (advertising-network version) | `daily_budget` column missing |
| **Advertising Network (createCampaign)** | `advertisingNetworkService.createCampaign` | `daily_budget` column missing |
| **Featured Ads consolidation** | `POST /api/ads/:id/feature` (dual storage) | Need to consolidate `ads.is_featured` vs `featured_ads` |

**Required migration before Phase 8.12:** `ALTER TABLE campaigns ADD COLUMN daily_budget DECIMAL(10,2) DEFAULT 0;`

---

## 8. Remaining Risks

| Risk | Severity | Blocker? | Mitigation |
|------|----------|----------|------------|
| `campaigns.daily_budget` missing | **CRITICAL** | **YES** (advertising-network createCampaign) | Add column via migration in Phase 8.12 |
| Dual featured-ads storage | **HIGH** | Partial (featured-ads consolidation) | Consolidate in Phase 8.12 |
| Shadowed advertising-network routes | **HIGH** | No | Resolve during extraction (remove dead handlers) |
| Duplicate revenue endpoints | **MEDIUM** | No | Documented; consolidate in Phase 8.12 |
| Dead `featured-ads-service.js` | **LOW** | No | Archive in Phase 8.11 |

---

## 9. Go / No-Go Decision

### Verdict: **CONDITIONAL GO**

| Subsystem | Decision |
|-----------|----------|
| **GO** — Phase 8.11: Shared Helpers, Subscription & Monetization, Campaign Analytics, Advertising Network (non-createCampaign), Monetization Engine, Payment Financial Platform | ✅ |
| **NO-GO** — Phase 8.12: Campaign Core (advertising createCampaign), Advertising Network createCampaign | Requires `daily_budget` migration |
| **NO-GO** — Featured Ads consolidation | Requires dual-storage resolution |

**Rationale:** The critical security and helper-extraction work from Phase 8.9 is complete. Most subsystems are ready for extraction. The single blocking issue is the missing `daily_budget` column, which affects only the advertising-network `createCampaign` function. This is a **narrow, well-defined blocker** that can be resolved with the idempotent migration in Phase 8.12.

---

## 10. Final Recommendation

**Proceed with Phase 8.11 extraction of the READY subsystems** (shared helpers, subscription-monetization, campaign analytics, non-createCampaign advertising-network routes, monetization engine, payment financial platform).

**Before Phase 8.12,** apply the `ALTER TABLE campaigns ADD COLUMN daily_budget DECIMAL(10,2) DEFAULT 0;` migration (idempotent, non-breaking) to un-block the advertising-network `createCampaign` function and the campaign-core extraction.

**Archive** `featured-ads-service.js` in Phase 8.11 (do not delete).

**Defer** the featured-ads dual-storage consolidation to Phase 8.12.

---

*This document is an audit only. No code, routes, modules, database schema, migrations, or files were modified.*