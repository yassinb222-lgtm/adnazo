# PHASE 8.8 — CAMPAIGN CONFLICT REMEDIATION PLAN

**Phase:** 8.8 — Campaign Conflict Remediation Plan (SAFE REFACTOR PREPARATION)
**Type:** Audit / Design only. Zero code, route, file, database, migration, or deletion changes.
**Date:** 2026-08-10
**Predecessors:** `CAMPAIGNS_DOMAIN_AUDIT.md` (8.7), `CAMPAIGN_CONFLICT_RESOLUTION_AUDIT.md` (8.7.1)
**Scope:** Prepare the Campaigns domain for future extraction by defining the canonical architecture, security model, shared helper design, and remediation roadmap.

---

## 1. Executive Summary

Phase 8.8 defines the **canonical campaign architecture** and the **safe remediation roadmap** required to unblock extraction. It does NOT modify any code.

The audit confirms the two most critical architectural defects:
1. **Dual-schema `campaigns` table** — `campaign-service.js` and `advertising-network-service.js` write to the same SQLite table with different columns. This is a data-integrity time bomb (Phase 8.7.1 finding, now detailed with actual schemas in §2).
2. **Insecure pause/resume POST routes** — the POST variants (L4930, L4940) lack the ownership check that the PATCH variants have. This is an authorization vulnerability (detailed in §4).

The remediation roadmap (§10) provides a 10-step, safety-ordered path. The extraction readiness matrix (§9) classifies every subsystem as READY, PARTIALLY READY, or BLOCKED. **Verdict: The domain is BLOCKED for extraction until Steps 1–5 are executed.**

---

## 2. Campaign Schema Audit

### 2.1 Actual Schema: `campaigns` (used by campaign-service — ACTIVE)

From `migrations/create_campaigns_system.sql`:

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK AUTOINCREMENT | |
| advertiser_id | INTEGER NOT NULL | |
| ad_id | INTEGER | campaign-service writes this |
| name | VARCHAR(255) NOT NULL | |
| campaign_type | VARCHAR(20) DEFAULT 'cpc' | |
| budget | DECIMAL(10,2) DEFAULT 0 | |
| spent | DECIMAL(10,2) DEFAULT 0 | |
| cpc | DECIMAL(10,2) DEFAULT 0 | campaign-service writes |
| cpm | DECIMAL(10,2) DEFAULT 0 | campaign-service writes |
| impressions | INTEGER DEFAULT 0 | |
| clicks | INTEGER DEFAULT 0 | |
| status | VARCHAR(20) DEFAULT 'active' | |
| start_date | DATETIME DEFAULT CURRENT_TIMESTAMP | |
| end_date | DATETIME | campaign-service writes |
| created_at | DATETIME DEFAULT CURRENT_TIMESTAMP | |

### 2.2 Expected Schema: `campaigns` (used by advertising-network-service — SHADOWED)

From `migrations/create_advertising_network.sql`:

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK AUTOINCREMENT | |
| advertiser_id | INTEGER | |
| name | VARCHAR | |
| campaign_type | VARCHAR(50) | |
| budget | DECIMAL | |
| **daily_budget** | DECIMAL | **NOT in campaign-service schema** |
| spent | DECIMAL | |
| status | VARCHAR | |

### 2.3 Schema Conflict Summary

| Column | campaign-service (LIVE) | advertising-network-service (SHADOWED) | Conflict |
|--------|------------------------|------------------------------------------|----------|
| `ad_id` | ✓ INSERT | ✗ not used | campaign-service-only |
| `cpc` | ✓ INSERT | ✗ not used | campaign-service-only |
| `cpm` | ✓ INSERT | ✗ not used | campaign-service-only |
| `end_date` | ✓ INSERT | ✗ not used | campaign-service-only |
| `daily_budget` | ✗ not used | ✓ INSERT | **advertising-network-only — MISSING from live schema** |
| `impressions` | ✓ UPDATE | ✓ (via track) | Both |
| `clicks` | ✓ UPDATE | ✓ (via track) | Both |
| `spent` | ✓ UPDATE | ✓ INSERT (0) | Both |

**Critical:** The `daily_budget` column is **missing from the live `campaigns` schema**. If the advertising-network-service `createCampaign` were ever un-shadowed, its `INSERT INTO campaigns (..., daily_budget, ...)` would fail with a "no such column" error.

### 2.4 Analytics Tables Schema Audit

| Table | Schema | Written By | Read By |
|-------|--------|-----------|---------|
| `campaign_analytics` | id, campaign_id, impressions, clicks, cost, date | **campaign-service** (trackImpression/trackClick) | campaign-service.getCampaignStats |
| `ad_impressions` | id, ad_id, campaign_id, user_id, cost, created_at | **advertising-network-service** (trackImpression) | advertising-network-service |
| `ad_clicks` | id, ad_id, user_id, campaign_id, cost, created_at | **advertising-network-service** (trackClick) | advertising-network-service |
| `ad_performance` | id, campaign_id, ad_id, impressions, clicks, conversions, conversion_type, cost, date | **advertising-network-service** (recordConversion, trackConversion) | advertising-network-service.getCampaignStats |
| `ad_conversions` | id, ad_id, campaign_id, user_id, conversion_type, conversion_value | **advertising-network-service** (trackConversion) | advertising-network-service |
| `featured_ads` | id, ad_id, priority_level, expires_at, created_at | **subscription-monetization-service** (featureAd) | subscription-monetization-service.getFeaturedAds |
| `featured_promotions` | id, ad_id, user_id, promotion_type, duration_days, start_date, end_date, status, admin_notes, reviewed_by, reviewed_at | **featured-ads-service.js** (DEAD — never imported) | — (dead) |
| `featured_analytics` | id, promotion_id, ad_id, views, clicks, favorites, shares, date | **featured-ads-service.js** (DEAD) | — (dead) |

**Unsafe Query Analysis:**

| Query | Source | Safety |
|-------|--------|--------|
| `INSERT INTO campaigns (..., daily_budget, ...)` | advertising-network-service L7 | **UNSAFE** — column missing from live schema; would fail at runtime if un-shadowed |
| `INSERT INTO campaigns (..., cpc, cpm, end_date)` | campaign-service L11 | **SAFE** — columns exist in live schema |
| `UPDATE campaigns SET impressions = impressions + 1` | campaign-service L146 | **SAFE** — column exists |
| `INSERT INTO campaign_analytics ... ON CONFLICT(campaign_id, date)` | campaign-service L153 | **SAFE** — uses campaign-service schema |
| `INSERT INTO ad_impressions (ad_id, campaign_id, user_id, cost)` | advertising-network-service L201 | **SAFE** — matches ad_impressions schema |
| `INSERT INTO ad_clicks (ad_id, campaign_id, user_id, cost)` | advertising-network-service L265 | **SAFE** — matches ad_clicks schema |
| `INSERT INTO ad_performance (campaign_id, ad_id, impressions, clicks, cost)` | advertising-network-service L216 | **SAFE** — matches ad_performance schema |
| `INSERT INTO ad_conversions (ad_id, campaign_id, user_id, conversion_type, conversion_value)` | advertising-network-service L327 | **SAFE** — matches ad_conversions schema |

**Missing Columns:**
- `campaigns.daily_budget` — needed by advertising-network-service, absent from live schema
- `campaigns.end_date` — used by campaign-service, present ✓
- `ad_performance` has no `user_id` (unlike ad_impressions/ad_clicks) — intentional (aggregate table)

---

## 3. Canonical Campaign Schema

### 3.1 Proposed Canonical `campaigns` Schema (DESIGN ONLY — NOT APPLIED)

Unified schema that satisfies BOTH services:

```sql
CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    ad_id INTEGER,                      -- campaign-service (featured/sponsored)
    name VARCHAR(255) NOT NULL,
    campaign_type VARCHAR(20) NOT NULL DEFAULT 'cpc',
    budget DECIMAL(10,2) NOT NULL DEFAULT 0,
    daily_budget DECIMAL(10,2) DEFAULT 0,   -- ADDED (advertising-network)
    spent DECIMAL(10,2) NOT NULL DEFAULT 0,
    cpc DECIMAL(10,2) DEFAULT 0,            -- campaign-service
    cpm DECIMAL(10,2) DEFAULT 0,            -- campaign-service
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active',
    start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_date DATETIME,                      -- campaign-service
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

**Key design decisions:**
1. **Base = campaign-service schema** (the LIVE, active one) — it has more columns and is the canonical owner of `campaigns`.
2. **Add `daily_budget`** as the only missing column needed by advertising-network-service.
3. **Keep `cpc`, `cpm`, `end_date`, `ad_id`** from campaign-service — they are the campaign-level pricing/targeting model.

### 3.2 Service Mapping Against Canonical Schema

| Column | campaign-service | advertising-network-service | Canonical |
|--------|------------------|------------------------------|-----------|
| advertiser_id | ✓ | ✓ | ✓ |
| ad_id | ✓ | ✗ | ✓ (keep) |
| name | ✓ | ✓ | ✓ |
| campaign_type | ✓ | ✓ | ✓ |
| budget | ✓ | ✓ | ✓ |
| daily_budget | ✗ | ✓ | ✓ (ADD) |
| spent | ✓ | ✓ | ✓ |
| cpc | ✓ | ✗ | ✓ (keep) |
| cpm | ✓ | ✗ | ✓ (keep) |
| impressions | ✓ | ✓ | ✓ |
| clicks | ✓ | ✓ | ✓ |
| status | ✓ | ✓ | ✓ |
| end_date | ✓ | ✗ | ✓ (keep) |

### 3.3 Migration Strategy (DO NOT APPLY)

**Migration file:** `migrations/unify_campaigns_schema.sql` (to be created in Phase 8.9 when approved)

```sql
-- SAFE: Add missing column only (idempotent)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_budget DECIMAL(10,2) DEFAULT 0;
```

**Migration order:**
1. Verify current `campaigns` schema (backup `adsmarket.db` first).
2. Add `daily_budget` column (idempotent `ADD COLUMN IF NOT EXISTS`).
3. Verify all existing campaign-service queries still work (no breaking change — only ADD).
4. Verify advertising-network-service `createCampaign` would now succeed (daily_budget column exists).
5. Run existing test suite (`test/campaign*.test.js`, `test/advertisement*.test.js`).

**Rollback strategy:** `ALTER TABLE campaigns DROP COLUMN daily_budget;` (only if no data depends on it).

---

## 4. Security Audit

### 4.1 Pause Campaign — Ownership Analysis

| Method | Path | Line | Handler | Ownership Check | Auth |
|--------|------|------|---------|-----------------|------|
| **PATCH** | `/api/campaigns/:id/pause` | L2403 | `campaignService.pauseCampaign(id, advertiserId)` | **YES** — passes `req.user.id` | `auth` |
| **POST** | `/api/campaigns/:id/pause` | L4930 | `advertisingNetworkService.pauseCampaign(id)` | **NO** — no advertiserId | `auth` |

**PATCH secure flow:** `req.user.id` → passed to `pauseCampaign(campaignId, advertiserId)` → service verifies `WHERE id = $1 AND advertiser_id = $2` (ownership).

**POST insecure flow:** `req.user.id` is authenticated but **not used** → `pauseCampaign(campaignId)` → `UPDATE campaigns SET status='paused' WHERE id = ?` → **any authenticated user can pause ANY campaign**.

### 4.2 Resume Campaign — Ownership Analysis

| Method | Path | Line | Handler | Ownership Check | Auth |
|--------|------|------|---------|-----------------|------|
| **PATCH** | `/api/campaigns/:id/resume` | L2413 | `campaignService.resumeCampaign(id, advertiserId)` | **YES** | `auth` |
| **POST** | `/api/campaigns/:id/resume` | L4940 | `advertisingNetworkService.resumeCampaign(id)` | **NO** | `auth` |

Same pattern — POST version is an **authorization vulnerability** (IDOR — Insecure Direct Object Reference).

### 4.3 Canonical Security Implementation (DESIGN ONLY)

**Canonical pause:**
```javascript
// PATCH /api/campaigns/:id/pause — ownership-enforced
app.patch("/api/campaigns/:id/pause", auth, async (req, res) => {
    const campaign = await campaignService.pauseCampaign(req.params.id, req.user.id);
    res.json(campaign);
});
```
`campaignService.pauseCampaign` MUST include: `UPDATE campaigns SET status='paused' WHERE id = $1 AND advertiser_id = $2`.

**Canonical resume:** Same pattern with `status='active'`.

**Security model:**
- All campaign mutations (pause/resume/update/delete) MUST verify `advertiser_id = req.user.id` (or `req.user.role === 'admin'`).
- The insecure POST variants (L4930, L4940) MUST be removed or delegated to the ownership-checked service.
- Admin access: allow `req.user.role === 'admin'` bypass (as campaign-service already does in `getCampaigns`).

---

## 5. Featured Ads Ownership Audit

### 5.1 Feature/Promotion Logic Inventory

| Implementation | Route(s) | Table(s) | Status |
|----------------|----------|----------|--------|
| **F1** — Raw SQL in server.js | `POST /api/ads/:id/feature` (L800) | `ads.is_featured` (boolean column) | **ACTIVE** (first-registered) |
| **F2** — Raw SQL in server.js | `POST /api/ads/:id/unfeature` (L840) | `ads.is_featured` | **ACTIVE** |
| **S8** — subscription-monetization-service | `POST /api/ads/:id/feature` (L4782) | `featured_ads` table | **SHADOWED** by F1 |
| **S9** — subscription-monetization-service | `GET /api/featured-ads` (L4792) | `featured_ads` table | **ACTIVE** (unique path) |
| **S10/S11** — pinAd/getPinnedAds | `POST /api/ads/:id/pin`, `GET /api/pinned-ads` | pinned_ads | **ACTIVE** |
| **featured-ads-service.js** | (never imported) | `featured_promotions`, `featured_analytics` | **DEAD** |

### 5.2 Ownership Determination

| Concern | Canonical Owner | Duplicate Owner | Dead Owner |
|---------|----------------|-----------------|------------|
| Feature an ad (set featured status) | **subscription-monetization-service S8** (uses `featured_ads` table — richer, has priority_level/expires_at) | **F1** (server.js raw SQL — `ads.is_featured` boolean, simpler) | — |
| Unfeature an ad | **F2** (server.js — only unfeature impl) | — | — |
| List featured ads | **S9** (subscription-monetization-service — `featured_ads` table) | — | — |
| Promotions workflow (approve/reject/expire) | — | — | **featured-ads-service.js** (dead) |
| Featured analytics | — | — | **featured-ads-service.js** (dead) |

### 5.3 Recommendation

**Canonical owner: `subscription-monetization-service`** for the featured-ads domain (S8, S9) because:
1. Uses the richer `featured_ads` table with `priority_level` and `expires_at`.
2. Already the canonical owner of subscription monetization.
3. The `ads.is_featured` boolean (F1/F2) is a **simpler legacy representation** that duplicates the concept.

**Consolidation:** Migrate F1/F2 to delegate to `subscriptionMonetizationService.featureAd`/an unfeature method. Keep F2 as the unfeature path but route through the service. The dead `featured-ads-service.js` promotion workflow (featured_promotions/featured_analytics tables) should be either adopted into the promotions module or removed — it is currently unreachable.

---

## 6. Shared Helper Extraction Design

### 6.1 Proposed Module: `src/utils/subscription-helpers.js`

**Purpose:** Extract `getUserSubscription`, `getFreePlan`, `checkAdLimit` from server.js into a shared, reusable module.

### 6.2 Exports Design

```javascript
// src/utils/subscription-helpers.js
const pool = require("../../db");

// Get user's current active subscription with plan details
async function getUserSubscription(userId) {
    const result = await pool.query(
        `SELECT s.*, sp.name AS plan_name, sp.price, sp.max_ads, sp.max_images,
                sp.featured_ads, sp.analytics_access, sp.priority_support
         FROM subscriptions s
         JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id = $1 AND s.status = 'active'
         ORDER BY s.id DESC
         LIMIT 1`,
        [userId]
    );
    return result.rows[0] || null;
}

// Get default FREE plan
async function getFreePlan() {
    const result = await pool.query("SELECT * FROM subscription_plans WHERE name = 'Free'");
    return result.rows[0] || null;
}

// Check if user can create an ad based on subscription limit
async function checkAdLimit(userId) {
    const subscription = await getUserSubscription(userId);
    const freePlan = await getFreePlan();
    const plan = subscription || freePlan;
    const adsCount = await pool.query(
        "SELECT COUNT(*) AS count FROM ads WHERE advertiser_id = $1 AND is_archived = false",
        [userId]
    );
    const maxAds = plan.max_ads === -1 || plan.max_ads === 999999 || plan.max_ads === 1000 ? Infinity : plan.max_ads;
    const currentAds = adsCount.rows[0].count;
    return {
        can_create: maxAds === Infinity || currentAds < maxAds,
        current_ads: currentAds,
        max_ads: maxAds,
        plan_name: plan.plan_name || plan.name,
        message: maxAds === Infinity || currentAds < maxAds
            ? null
            : `Ad limit reached. Your ${plan.plan_name || plan.name} plan allows maximum ${maxAds} ads. Please upgrade your plan.`
    };
}

module.exports = { getUserSubscription, getFreePlan, checkAdLimit };
```

### 6.3 Dependencies

| Helper | Depends On | Consumed By |
|--------|-----------|-------------|
| `getUserSubscription` | `pool` (db.js) | server.js L304, L699, L812, L867, L893; Ads module |
| `getFreePlan` | `pool` (db.js), `subscription_plans` table | server.js L306, L530, L701, L868, L894 |
| `checkAdLimit` | `getUserSubscription`, `getFreePlan`, `pool`, `ads` table | server.js L3506 (Ads route) |

**External dependency:** All three depend on `pool` (SQLite wrapper) — no circular dependency risk.

### 6.4 Migration Order (DO NOT IMPLEMENT)

1. Create `src/utils/subscription-helpers.js` with the three functions.
2. In server.js, replace the inline definitions (L268–288, L866–888) with `const { getUserSubscription, getFreePlan, checkAdLimit } = require("./src/utils/subscription-helpers");`.
3. Update all 12 call sites (L304, L306, L530, L699, L701, L812, L867, L868, L893, L894, L3506) to use the imported functions.
4. Verify the Ads module (L3506) still functions — this is the CRITICAL consumer.
5. Run the full test suite.

**Critical constraint:** This extraction MUST happen BEFORE any campaign/subscription route extraction, because routes in Ads, Subscription, and Campaign domains all depend on these helpers.

---

## 7. Revenue Duplication Analysis

### 7.1 Revenue Calculation Inventory

| Implementation | Source | Table(s) | Formula |
|----------------|--------|----------|---------|
| `campaignService.getAdminAdRevenue` | campaign-service.js L481 | `campaigns` (spent), `campaign_analytics` | SUM(campaigns.spent) + campaign count |
| `advertisingNetworkService.getAdminAdRevenue` | advertising-network-service.js L416 | `ad_performance`, `ad_conversions`, `campaigns` | SUM(impressions/clicks/conversions from ad_performance) |
| `subscriptionMonetizationService.getAdminRevenue` | subscription-monetization-service.js L299 | `payments` | SUM(amount) WHERE payment_status='completed' (30-day / yearly) |
| `monetizationEngine.revenueSnapshot()` | monetization-engine.js | `ledger_accounts`, `ledger_entries` | Ledger balance snapshot |
| `paymentFinancialPlatform` admin-finance-dashboard | payment-financial-platform.js | `payments`, `invoices`, `refunds`, `payouts` | Aggregated finance dashboard |

### 7.2 Duplicate Revenue Calculations

| Revenue Metric | claim: campaign-service | claim: advertising-network | claim: subscription-monetization | claim: monetization-engine | claim: payment-financial |
|----------------|------------------------|---------------------------|----------------------------------|----------------------------|--------------------------|
| Ad revenue | ✓ (campaigns.spent) | ✓ (ad_performance) | ✗ | ✗ | ✓ |
| Subscription revenue | ✗ | ✗ | ✓ (payments) | ✓ (ledger) | ✓ |
| Total platform revenue | ✗ | ✗ | ✓ (payments) | ✓ (ledger) | ✓ |

**4 different revenue endpoints** (from Phase 8.7):
- `GET /api/admin/ad-revenue` (C7, campaign-service)
- `GET /api/admin/ad-network/revenue` (A8, advertising-network)
- `GET /api/admin/revenue` (S7, subscription-monetization)
- `GET /api/billing/revenue` (M11, monetization-engine)

**Canonical recommendation:** `payment-financial-platform` should be the canonical owner of financial revenue (it has the richest ledger/finance model). The campaign/ad-network revenue endpoints should report **advertising spend** (campaigns.spent + ad_performance) as a DELTA, not as total platform revenue.

### 7.3 Duplicate Subscription Lifecycle Logic

| Lifecycle Step | subscription-monetization-service | monetization-engine | server.js raw helpers |
|----------------|-----------------------------------|---------------------|----------------------|
| Create | S2 `createSubscription` (L4713) | M2 `/billing/subscribe` | H3 `/api/subscription/subscribe` |
| Renew | S3 `renewSubscription` (L4732) | M10 `/billing/renewals/process` | — |
| Cancel | S4 `cancelSubscription` (L4742) | M3 `/billing/cancel` | H4 `/api/cancel-subscription` |
| Get my plan | S5 `getMyPlan` (L4752) | — | H2 `/api/subscription/my` |

**3 parallel implementations** of subscription creation/cancel. **Canonical:** subscription-monetization-service (S-routes).

### 7.4 Duplicate Plan Resolution Logic

| Plan Resolution | subscription-monetization-service | monetization-engine | server.js helpers |
|----------------|-----------------------------------|---------------------|-------------------|
| List plans | S1 `getPlans` (L4703) | M1 `/billing/plans` | H1 `/api/subscription/plans` |
| Resolve current plan | `getUserPlan` | entitlements lookup | `getUserSubscription` |

**3 plan endpoints, 2 plan-resolution mechanisms.** Canonical: `GET /api/plans` (S1) + `getUserSubscription` helper.

---

## 8. Subscription Lifecycle Analysis

### 8.1 Lifecycle States

| State | subscription-monetization-service | monetization-engine | server.js |
|-------|-----------------------------------|---------------------|-----------|
| `active` | ✓ createSubscription | ✓ subscribe | ✓ subscribe |
| `cancelled` | ✓ cancelSubscription | ✓ cancel | ✓ cancel-subscription |
| `renewed` | ✓ renewSubscription | ✓ renewals/process | ✗ |
| `expired` | ✗ | ✓ (processDueRenewals) | ✗ |

### 8.2 Ownership Boundary

- **subscription-monetization-service** owns: plan listing, subscription lifecycle (create/renew/cancel), user plan resolution, feature/pin ads, coupons, invoices. **CANONICAL.**
- **monetization-engine** owns: entitlements, ledger, billing audit, payment gateways, renewals processing, boosts. **COMPLEMENTARY** (unique capabilities) but overlaps subscription lifecycle.
- **server.js raw helpers** own: `getUserSubscription`, `getFreePlan`, `checkAdLimit` — the **shared subscription state resolvers**. Should be extracted to shared module (§6).

### 8.3 Consolidation Plan

1. subscription-monetization-service = canonical lifecycle (create/renew/cancel/get-my-plan).
2. monetization-engine = canonical billing/entitlements/ledger (keep M1, M4–M12; deprecate M2/M3 which duplicate lifecycle).
3. server.js helpers = extract to `src/utils/subscription-helpers.js`.
4. payment-financial-platform = canonical financial reporting (§7.2).

---

## 9. Extraction Readiness Matrix

| Subsystem | Readiness | Justification |
|-----------|-----------|---------------|
| **Campaign Core (campaign-service CRUD)** | **BLOCKED** | `campaigns` table dual-schema conflict (§2) must be resolved first. Ownership model (PATCH vs POST) must be unified (§4). |
| **Campaign Analytics (stats, revenue, priority)** | **PARTIALLY READY** | `getCampaignStats`/`getAdminAdRevenue`/`getAdPriorityScore` are self-contained in campaign-service. BUT revenue duplicates other endpoints (§7). |
| **Advertising Network (sponsored/premium/conversion)** | **BLOCKED** | Uses `daily_budget` column missing from `campaigns` schema (§2.3). Must add column first. |
| **Promotions & Featured Ads** | **BLOCKED** | F1/F2 vs S8 dual-storage conflict (§5). Dead `featured-ads-service.js` must be resolved. |
| **Subscription & Monetization (S-routes)** | **PARTIALLY READY** | Self-contained service. BUT shared helpers (`getUserSubscription`, `getFreePlan`, `checkAdLimit`) must be extracted first (§6). |
| **Monetization Engine (M-routes)** | **READY** | Already modularized (mounted at `/api`). Only overlaps lifecycle (M2/M3) to deprecate. |
| **Payment Financial Platform** | **READY** | Already modularized (mounted). Canonical financial owner. |
| **Shared Subscription Helpers** | **BLOCKED** | Still inline in server.js (§6). Extraction is a prerequisite for all other extractions. |
| **Dead `featured-ads-service.js`** | **BLOCKED** | Dead code, never imported. Must be removed or adopted before Promotions extraction. |

**Summary:**
- **READY:** Monetization Engine, Payment Financial Platform (2)
- **PARTIALLY READY:** Campaign Analytics, Subscription & Monetization (2)
- **BLOCKED:** Campaign Core, Advertising Network, Promotions & Featured Ads, Shared Helpers, Dead service (5)

---

## 10. Step-by-Step Remediation Roadmap

> **DESIGN ONLY.** No step is executed in this phase. Each step becomes a Phase 8.9+ task when approved.

| Step | Action | Type | Risk | Prerequisite |
|------|--------|------|------|--------------|
| **1** | **Unify `campaigns` schema** — create `migrations/unify_campaigns_schema.sql` adding `daily_budget` column. | DB migration | CRITICAL | §3.3 |
| **2** | **Secure pause/resume** — remove/delegate insecure POST variants (L4930, L4940); keep PATCH (ownership-checked). | Security fix | HIGH | §4.3 |
| **3** | **Consolidate `/api/ads/:id/feature`** — route through `subscriptionMonetizationService.featureAd` (canonical); migrate F1/F2 to delegate. | Refactor | HIGH | §5.3 |
| **4** | **Extract shared subscription helpers** — create `src/utils/subscription-helpers.js`; update 12 call sites. | Refactor | CRITICAL | §6.4 |
| **5** | **Resolve dead `featured-ads-service.js`** — adopt into promotions module OR delete. | Cleanup | LOW | §5.3 |
| **6** | **Consolidate subscription lifecycle** — deprecate monetization-engine M2/M3 and server.js H2–H4. | Refactor | MEDIUM | Steps 3–4 |
| **7** | **Consolidate plan listing** — keep `GET /api/plans` (S1); deprecate M1 and H1. | Refactor | MEDIUM | Step 6 |
| **8** | **Consolidate revenue** — make payment-financial-platform canonical; campaign endpoints report ad-spend delta. | Refactor | MEDIUM | Step 7 |
| **9** | **Extract Campaign Core** → `src/modules/campaigns/campaigns-routes.js`. | Extraction | HIGH | Steps 1–2 |
| **10** | **Extract remaining domains** (Analytics, Promotions, Subscriptions, Advertising Network) per Phase 8.7 §8. | Extraction | MEDIUM | Steps 3–8 |

**Execution boundary:** Steps 1–8 are **conflict remediation** (Phase 8.9). Steps 9–10 are **extraction** (Phase 8.10+). Steps 9–10 MUST NOT begin until 1–8 are complete.

---

## 11. Risk Assessment

| Risk | Severity | Impact | Mitigation |
|------|----------|--------|------------|
| `campaigns.daily_budget` missing | **CRITICAL** | Advertising-network INSERT fails if un-shadowed | Step 1: add column |
| POST pause/resume IDOR | **HIGH (security)** | Any auth user can pause/resume any campaign | Step 2: remove/delegate POST |
| Featured status dual-storage | **HIGH** | `ads.is_featured` vs `featured_ads` table inconsistency | Step 3: consolidate |
| Shared helpers extraction | **CRITICAL** | Breaks Ads route L3506 if done wrong | Step 4: extract to shared module, update all call sites |
| Dead `featured-ads-service.js` | **LOW** | Unreachable code, maintenance burden | Step 5: remove/adopt |
| 3 subscription implementations | **MEDIUM** | Inconsistent billing | Steps 6–7 |
| 4 revenue endpoints | **MEDIUM** | Conflicting revenue reports | Step 8 |
| Premature extraction (before Steps 1–8) | **CRITICAL** | Data corruption + broken routes | Enforce execution boundary |

---

## 12. Final Verdict

**The Campaigns domain is BLOCKED for extraction until Steps 1–5 of the remediation roadmap are executed.**

The canonical architecture is now defined:
- **Canonical `campaigns` schema:** campaign-service base + `daily_budget` column (§3.1).
- **Canonical security model:** all campaign mutations ownership-checked via `advertiser_id`; PATCH is canonical for pause/resume (§4.3).
- **Canonical featured-ads owner:** subscription-monetization-service (§5.3).
- **Canonical shared helpers:** `src/utils/subscription-helpers.js` (§6).
- **Canonical revenue owner:** payment-financial-platform (§7.2).
- **Canonical subscription lifecycle:** subscription-monetization-service (§8.3).

**Future extraction path unlocked:** Once Steps 1–5 are executed (Phase 8.9 — Conflict Remediation), the domain becomes extraction-ready. Then Steps 9–10 (Phase 8.10+) can safely extract to `src/modules/` following the Phase 8.7 extraction order, with an expected **~592-line reduction** from server.js.

**Recommended next action:** Approve Phase 8.9 — Conflict Remediation (code changes) to execute Steps 1–5. Re-run this audit after each step to confirm safety.

---

*This document is an audit/design only. No code, routes, files, database schema, migrations, payments, verification, enterprise modules, or extractions were modified.*