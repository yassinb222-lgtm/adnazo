# PHASE 8.12D — CAMPAIGN ALIGNMENT PLAN

**Phase:** 8.12D — Campaign Schema Alignment Plan
**Type:** Audit and planning only. Zero code, database, migration, or extraction changes.
**Date:** 2026-08-10
**Predecessors:** `PHASE_8_12C_CAMPAIGN_SCHEMA_TRUTH_AUDIT.md` (8.12C)

---

## 1. Executive Summary

This plan defines the **single implementation path** to align the Campaign services with the live database, based on the truth established in Phase 8.12C.

**Core finding:** The live `campaigns` table uses the **advertising-network schema** (`daily_budget` present; `cpc`/`cpm`/`end_date`/`ad_id`/`impressions`/`clicks`/`start_date` missing). The **active** `campaignService.createCampaign` targets columns that don't exist → **would fail at runtime**. The **shadowed** `advertisingNetworkService.createCampaign` targets columns that do exist → **would succeed**.

**Recommended path:** **Option A (advertising-network canonical) + schema expansion** to add the 7 missing campaign-service columns. This is the lowest-risk, highest-readiness path.

---

## 2. Active Route Verification

| Route | Line | Handler | Status | Schema Match |
|-------|------|---------|--------|--------------|
| `POST /api/campaigns` | ~2366 | `campaignService.createCampaign` | **ACTIVE** (first-registered) | ❌ **MISMATCH** (needs cpc/cpm/end_date/ad_id) |
| `POST /api/campaigns` | ~4865 | `advertisingNetworkService.createCampaign` | **SHADOWED** (dead) | ✅ **MATCH** (daily_budget/spent exist) |

**Runtime behavior:** The active route would throw `no such column: cpc` (or similar) when a client POSTs to `/api/campaigns`. The shadowed route would succeed if it were first.

---

## 3. Failure Analysis

### 3.1 Exact SQL Causing Failure

`campaignService.createCampaign` (campaign-service.js L11):

```sql
INSERT INTO campaigns
(advertiser_id, ad_id, name, campaign_type, budget, cpc, cpm, status, end_date)
VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
RETURNING *
```

### 3.2 Columns Causing Failure

| Column | Live DB? | Failure |
|--------|----------|---------|
| `ad_id` | ❌ | `no such column: ad_id` |
| `cpc` | ❌ | `no such column: cpc` |
| `cpm` | ❌ | `no such column: cpm` |
| `end_date` | ❌ | `no such column: end_date` |

### 3.3 Other Affected Statements

| Statement | Column | Failure |
|-----------|--------|---------|
| `UPDATE campaigns SET impressions = impressions + 1` (trackImpression) | `impressions` | ❌ Missing |
| `UPDATE campaigns SET clicks = clicks + 1, spent = spent + cpc` (trackClick) | `clicks`, `cpc` | ❌ Missing |
| `UPDATE campaigns SET status='ended', end_date=...` (endCampaign) | `end_date` | ❌ Missing |
| `SELECT ... FROM campaigns c` (getCampaigns) | various | ⚠️ Partial (reads may work if columns not referenced) |

---

## 4. Schema Expansion Plan (DESIGN ONLY — NOT EXECUTED)

### 4.1 Idempotent Migration Design

**File (to be created when approved):** `migrations/expand-campaigns-schema.sql`

```sql
-- Add campaign-service columns if missing (idempotent)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS ad_id INTEGER;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS cpc DECIMAL(10,2) DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS cpm DECIMAL(10,2) DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS impressions INTEGER DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS clicks INTEGER DEFAULT 0;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS start_date DATETIME DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS end_date DATETIME;
```

### 4.2 Properties

- **Idempotent:** Safe to run multiple times.
- **Non-destructive:** Only ADDs columns; no removals.
- **Preserves data:** Existing rows get defaults (0 / NULL / CURRENT_TIMESTAMP).
- **Unblocks:** `campaignService.createCampaign`, `trackImpression`, `trackClick`, `endCampaign`.

---

## 5. Service Alignment Options

### 5.1 Option A — Advertising Network canonical

| Criterion | Score (1-5) |
|-----------|-------------|
| Risk | 2 (low) |
| Complexity | 2 (low) |
| Maintainability | 3 (medium) |
| Extraction readiness | 4 (high) |
| **Total** | **11/20** |

**Pros:** Matches live DB; advertising-network createCampaign unblocked now.
**Cons:** campaign-service routes (analytics, priority-score) still need schema columns for reads.

### 5.2 Option B — Campaign Service canonical

| Criterion | Score (1-5) |
|-----------|-------------|
| Risk | 5 (high) |
| Complexity | 4 (high) |
| Maintainability | 3 (medium) |
| Extraction readiness | 2 (low) |
| **Total** | **14/20** |

**Pros:** Matches the active route.
**Cons:** Requires removing `daily_budget` (destructive) or keeping both; high risk.

### 5.3 Option C — Merge both services

| Criterion | Score (1-5) |
|-----------|-------------|
| Risk | 4 (high) |
| Complexity | 5 (very high) |
| Maintainability | 5 (high) |
| Extraction readiness | 3 (medium) |
| **Total** | **17/20** |

**Pros:** Single canonical service; cleanest end-state.
**Cons:** Highest complexity; requires significant refactor.

### 5.4 Recommendation

**Option A (advertising-network canonical) + schema expansion** is the recommended path. It has the **lowest risk** and **highest extraction readiness** while still enabling campaign-service reads via the added columns. Option C (merge) is the ideal end-state but should be deferred until after extraction.

---

## 6. Route Ownership Resolution

| Route | Recommendation |
|-------|----------------|
| `POST /api/campaigns` (campaign-service) | **DEPRECATE** — schema mismatch; replace with advertising-network version |
| `POST /api/campaigns` (advertising-network) | **MAKE ACTIVE** — schema matches live DB |
| `GET /api/campaigns` (campaign-service) | **KEEP ACTIVE** — reads work (no missing columns referenced in basic SELECT) |
| `GET /api/campaigns` (advertising-network) | **DEPRECATE** (shadowed) |
| `PUT /api/campaigns/:id` (campaign-service) | **KEEP ACTIVE** — ownership-checked |
| `PUT /api/campaigns/:id` (advertising-network) | **DEPRECATE** (shadowed, no ownership check) |
| `PATCH /api/campaigns/:id/pause` (campaign-service) | **KEEP ACTIVE** — ownership-checked |
| `POST /api/campaigns/:id/pause` (advertising-network) | **DEPRECATE** (Phase 8.9 hardened, but redundant) |
| `PATCH /api/campaigns/:id/resume` (campaign-service) | **KEEP ACTIVE** |
| `POST /api/campaigns/:id/resume` (advertising-network) | **DEPRECATE** |
| `GET /api/campaigns/:id/stats` | **KEEP** (campaign-analytics module active) |
| `GET /api/admin/ad-revenue` | **KEEP** (campaign-analytics module) |
| `GET /api/ads/:id/priority-score` | **KEEP** (campaign-analytics module) |
| `DELETE /api/campaigns/:id` | **KEEP** (advertising-network module) |
| `/api/sponsored-ads`, `/api/premium-ads` | **KEEP** (advertising-network module) |
| `/api/campaigns/:id/track-conversion` | **KEEP** (advertising-network module) |

---

## 7. End-State Architecture

### 7.1 Services

| Service | Role |
|---------|------|
| `advertising-network-service.js` | **Canonical** campaign CRUD + sponsored/premium/conversion |
| `campaign-service.js` | **Analytics + priority-score** (reads after schema expansion) |
| `subscription-monetization-service.js` | Subscription + featured-ads (canonical) |

### 7.2 Routes

| Module | Routes |
|--------|--------|
| `src/modules/campaign-analytics/` | stats, ad-revenue, priority-score |
| `src/modules/advertising-network/` | createCampaign, delete, sponsored, premium, track-conversion, ad-network-revenue |
| `src/modules/subscription/` | plans, subscriptions, featured-ads, coupons, invoices (to be extracted) |

### 7.3 Schema

```sql
campaigns (
  id, advertiser_id, ad_id, name, campaign_type, budget,
  daily_budget, spent, cpc, cpm, impressions, clicks,
  status, start_date, end_date, created_at
)
```

### 7.4 Analytics Ownership

| Analytics | Owner |
|-----------|-------|
| Campaign stats | `campaign_analytics` (campaign-service) |
| Ad performance | `ad_performance` (advertising-network) |
| Revenue (campaign) | `campaigns.spent` + `campaign_analytics` |
| Revenue (ad-network) | `ad_performance` + `ad_conversions` |

### 7.5 Advertising Ownership

| Concern | Owner |
|---------|-------|
| Campaign CRUD | advertising-network-service |
| Sponsored ads | advertising-network-service |
| Premium ads | advertising-network-service |
| Conversion tracking | advertising-network-service |
| Featured ads | subscription-monetization-service |

---

## 8. Recommended Path

**Step 1 (Phase 8.13):** Apply the schema expansion migration (add 7 columns: `ad_id`, `cpc`, `cpm`, `impressions`, `clicks`, `start_date`, `end_date`).

**Step 2 (Phase 8.13):** Make `advertisingNetworkService.createCampaign` the active route (move it before campaign-service's version, or remove the campaign-service duplicate).

**Step 3 (Phase 8.13):** Extract `createCampaign` to `src/modules/advertising-network/advertising-network-create-routes.js`.

**Step 4 (Phase 8.13):** Remove shadowed duplicate campaign routes (campaign-service POST/GET/PUT campaigns, advertising-network track-impression/click).

**Step 5 (Phase 8.14):** Extract subscription routes to `src/modules/subscription/subscription-routes.js`.

**Step 6 (Phase 8.14):** Consolidate featured-ads dual-storage (canonical = `featured_ads` table).

---

## 9. Final Verdict

**The recommended implementation path is clear:**

1. **Schema expansion** (add 7 campaign-service columns) — unblocks campaign-service reads/analytics.
2. **Make advertising-network createCampaign active** — matches live DB.
3. **Extract advertising-network createCampaign** — now unblocked.
4. **Remove shadowed duplicate routes** — cleanup.
5. **Extract subscription routes** — complete the domain.

**This path has the lowest risk, highest extraction readiness, and provides one clear implementation direction.**

---

*This is an audit and planning document only. No code, database, migration, or extraction changes were made.*