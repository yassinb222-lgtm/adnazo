# PHASE 8.12C — CAMPAIGN SCHEMA TRUTH AUDIT

**Phase:** 8.12C — Campaign Schema Truth Audit
**Type:** Audit only. Zero code, database, migration, or extraction changes.
**Date:** 2026-08-10
**Predecessors:** `PHASE_8_12B_CAMPAIGN_FINALIZATION_REPORT.md` (8.12B)

---

## 1. Executive Summary

This audit establishes the **REAL canonical campaign architecture** by examining the actual live database schema, the two service implementations, and the runtime route registration.

**Critical finding from Phase 8.12B (confirmed):**
The live `campaigns` table uses the **advertising-network schema**, NOT the campaign-service schema. This means:
- `daily_budget` **EXISTS** (advertising-network unblocked).
- `cpc`, `cpm`, `end_date`, `ad_id`, `impressions`, `clicks`, `start_date` are **MISSING** (campaign-service blocked).

**Canonical recommendation: Option A — Advertising Network schema is the canonical base**, with a **merged extension** (Option C elements) to support campaign-service reads.

---

## 2. Campaign Service Audit

**File:** `campaign-service.js` (466 lines) — uses `pool.query` ($1 placeholders, SQLite wrapper).

### 2.1 Columns Used

| Column | Operation | Type |
|--------|-----------|------|
| `advertiser_id` | INSERT (createCampaign) | Write |
| `ad_id` | INSERT (createCampaign) | Write |
| `name` | INSERT (createCampaign) | Write |
| `campaign_type` | INSERT (createCampaign) | Write |
| `budget` | INSERT (createCampaign) | Write |
| `cpc` | INSERT (createCampaign) | Write |
| `cpm` | INSERT (createCampaign) | Write |
| `status` | INSERT + UPDATE (pause/resume/end) | Write |
| `end_date` | INSERT (createCampaign) + UPDATE (endCampaign) | Write |
| `impressions` | UPDATE (trackImpression) | Write |
| `clicks` | UPDATE (trackClick) | Write |
| `spent` | UPDATE (trackClick) | Write |
| `id` | SELECT/WHERE | Read |

### 2.2 Key Operations

- **INSERT** (createCampaign, L11): `advertiser_id, ad_id, name, campaign_type, budget, cpc, cpm, status, end_date`
- **UPDATE** (pause/resume/end): `status`
- **UPDATE** (trackImpression, L146): `impressions = impressions + 1`
- **UPDATE** (trackClick, L185): `clicks = clicks + 1, spent = spent + cpc`
- **INSERT/UPDATE** (campaign_analytics, L153/192): `campaign_id, impressions, clicks, cost, date`
- **SELECT** (getCampaigns, L100): `campaigns` + `campaign_analytics`
- **UPDATE** (endCampaign, L83): `status='ended', end_date`

---

## 3. Advertising Network Audit

**File:** `advertising-network-service.js` (425 lines) — uses `db.prepare` (? placeholders, raw SQLite).

### 3.1 Columns Used

| Column | Operation | Type |
|--------|-----------|------|
| `advertiser_id` | INSERT (createCampaign) | Write |
| `name` | INSERT (createCampaign) | Write |
| `campaign_type` | INSERT (createCampaign) | Write |
| `budget` | INSERT (createCampaign) | Write |
| `daily_budget` | INSERT (createCampaign) | Write |
| `spent` | INSERT (createCampaign, default 0) + UPDATE (trackClick) | Write |
| `status` | INSERT + UPDATE (pause/resume) | Write |
| `id` | SELECT/WHERE | Read |

### 3.2 Key Operations

- **INSERT** (createCampaign, L7): `advertiser_id, name, campaign_type, budget, daily_budget, spent, status`
- **UPDATE** (pause/resume): `status`
- **UPDATE** (trackClick, L242/306): `spent = spent + ?`
- **INSERT** (trackImpression, L201): `ad_impressions (ad_id, campaign_id, user_id, cost)`
- **INSERT** (trackClick, L265): `ad_clicks (ad_id, campaign_id, user_id, cost)`
- **INSERT** (trackConversion, L327): `ad_conversions`
- **INSERT/UPDATE** (ad_performance, L216/282/346): `campaign_id, ad_id, impressions, clicks, conversions, cost`
- **SELECT** (getCampaignStats, L383): `ad_performance`
- **SELECT** (getAdminAdRevenue, L419): `campaigns, ad_performance, ad_conversions`

---

## 4. Runtime Usage Audit

### 4.1 Active createCampaign

The `POST /api/campaigns` route is registered **twice**:
1. **Line ~2366** → `campaignService.createCampaign` (uses `ad_id`, `cpc`, `cpm`, `end_date`)
2. **Line ~4865** → `advertisingNetworkService.createCampaign` (uses `daily_budget`)

**Express first-match-wins:** the `campaignService` version (line ~2366) is **ACTIVE**; the `advertisingNetworkService` version (line ~4865) is **SHADOWED/dead**.

### 4.2 CONTRADICTION — Active vs Schema

| Reality | Detail |
|---------|--------|
| **Active createCampaign** | `campaignService.createCampaign` (INSERTs `cpc`, `cpm`, `end_date`, `ad_id`) |
| **Live DB schema** | Has `daily_budget` but **MISSING** `cpc`, `cpm`, `end_date`, `ad_id` |

**This means the ACTIVE `campaignService.createCampaign` would FAIL at runtime** (INSERT with columns that don't exist in the live table). The **shadowed** `advertisingNetworkService.createCampaign` would **SUCCEED** (its columns `daily_budget`, `spent` exist).

**This is a critical runtime inconsistency:** the active implementation targets a schema that doesn't exist, and the dead implementation targets the schema that does exist.

### 4.3 Which is dead

- `advertisingNetworkService.createCampaign` route: **SHADOWED** (dead at runtime, but its schema matches the live DB).
- `campaignService.createCampaign` route: **ACTIVE** (but its schema does NOT match the live DB).

---

## 5. Schema Matrix

| Column | campaign-service | advertising-network-service | Live DB |
|--------|------------------|----------------------------|---------|
| `id` | ✅ | ✅ | ✅ |
| `advertiser_id` | ✅ | ✅ | ✅ |
| `ad_id` | ✅ | ❌ | ❌ **MISSING** |
| `name` | ✅ | ✅ | ✅ |
| `campaign_type` | ✅ | ✅ | ✅ |
| `budget` | ✅ | ✅ | ✅ |
| `daily_budget` | ❌ | ✅ | ✅ |
| `spent` | ✅ | ✅ | ✅ |
| `status` | ✅ | ✅ | ✅ |
| `cpc` | ✅ | ❌ | ❌ **MISSING** |
| `cpm` | ✅ | ❌ | ❌ **MISSING** |
| `impressions` | ✅ | ❌ | ❌ **MISSING** |
| `clicks` | ✅ | ❌ | ❌ **MISSING** |
| `start_date` | ✅ | ❌ | ❌ **MISSING** |
| `end_date` | ✅ | ❌ | ❌ **MISSING** |
| `created_at` | ✅ | ✅ | ✅ |

**Live DB matches advertising-network for 8/9 columns** (only `daily_budget` differs, which exists). Campaign-service has 11 columns, only 5 of which exist in the live DB.

---

## 6. Canonical Schema Recommendation

### Option Selection: **Option A — Advertising Network schema is canonical base**

**Rationale:**
1. The **live DB already matches** the advertising-network schema (8/9 columns match).
2. The **advertising-network service is the one whose schema actually works** against the live DB.
3. The campaign-service schema is **incompatible** with the live DB (6 missing columns).

**Merged extension (limited Option C):**
Add the campaign-service columns that are needed for read/analytics compatibility:
- `cpc`, `cpm`, `end_date` (core campaign-service INSERT columns)
- `impressions`, `clicks` (counter columns used in trackImpression/trackClick)
- `ad_id` (campaign-service associates ads to campaigns)
- `start_date` (campaign lifecycle)

**Recommended canonical schema = advertising-network base + campaign-service extension:**

```sql
CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER NOT NULL,
    ad_id INTEGER,                    -- ADD (campaign-service)
    name VARCHAR(255) NOT NULL,
    campaign_type VARCHAR(20) NOT NULL DEFAULT 'cpc',
    budget DECIMAL(10,2) NOT NULL DEFAULT 0,
    daily_budget DECIMAL(10,2) DEFAULT 0,   -- EXISTS
    spent DECIMAL(10,2) NOT NULL DEFAULT 0,
    cpc DECIMAL(10,2) DEFAULT 0,            -- ADD (campaign-service)
    cpm DECIMAL(10,2) DEFAULT 0,            -- ADD (campaign-service)
    impressions INTEGER DEFAULT 0,          -- ADD (campaign-service)
    clicks INTEGER DEFAULT 0,               -- ADD (campaign-service)
    status VARCHAR(20) DEFAULT 'active',
    start_date DATETIME DEFAULT CURRENT_TIMESTAMP,  -- ADD (campaign-service)
    end_date DATETIME,                      -- ADD (campaign-service)
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 7. Migration Impact Analysis

### 7.1 Affected Routes

| Route | Impact |
|-------|--------|
| `POST /api/campaigns` (campaign-service) | **Currently broken** (schema mismatch). Requires `cpc`/`cpm`/`end_date`/`ad_id` columns. |
| `POST /api/campaigns` (advertising-network) | **Shadowed**; would work if un-shadowed (schema matches). |
| `GET /api/campaigns/:id/stats` | Reads `campaign_analytics` (campaign-service) — table exists. |
| `/api/campaigns/:id/track-*` | Both services write different analytics tables. |

### 7.2 Affected Services

| Service | Impact |
|---------|--------|
| `campaign-service.js` | **BLOCKED** — needs 6 columns added to live table. |
| `advertising-network-service.js` | **UNBLOCKED** — schema matches live DB. |

### 7.3 Affected Tables

| Table | Impact |
|-------|--------|
| `campaigns` | Needs 7 columns added (ad_id, cpc, cpm, impressions, clicks, start_date, end_date) for campaign-service compatibility. |
| `campaign_analytics` | Used by campaign-service; exists. |
| `ad_impressions`, `ad_clicks`, `ad_performance`, `ad_conversions` | Used by advertising-network; exist. |

### 7.4 Affected Analytics

| Analytics | Source |
|-----------|--------|
| Campaign stats | `campaign_analytics` (campaign-service) |
| Ad performance | `ad_performance` (advertising-network) |
| Revenue (campaign) | `campaigns.spent` + `campaign_analytics` |
| Revenue (ad-network) | `ad_performance` + `ad_conversions` |

---

## 8. Extraction Readiness

| Subsystem | Readiness | Justification |
|-----------|-----------|---------------|
| **Campaign Core** | **BLOCKED** | Schema mismatch: campaign-service needs 7 missing columns. |
| **Advertising Network** | **PARTIALLY READY** | Schema matches; `createCampaign` unblocked. Shadowed duplicate routes need resolution. |
| **Campaign Analytics** | **PARTIALLY READY** | `campaign_analytics` table exists; but campaign-service reads may fail if campaigns table lacks its columns. |
| **Subscription** | **READY** | Shared helpers extracted; no campaign schema dependency. |
| **Featured Ads** | **PARTIALLY READY** | Canonical = `featured_ads` table; dual-storage not consolidated. |

---

## 9. Final Recommendation

1. **Adopt advertising-network schema as the canonical base** (Option A).
2. **Add the 7 missing campaign-service columns** (`ad_id`, `cpc`, `cpm`, `impressions`, `clicks`, `start_date`, `end_date`) via an idempotent migration — this is the **real blocker**.
3. **Resolve the active-route mismatch:** either:
   - **Option A1:** Make `advertisingNetworkService.createCampaign` the active route (it matches the schema), OR
   - **Option A2:** Add the campaign-service columns and keep `campaignService.createCampaign` active.
4. **Extract advertising-network `createCampaign`** (unblocked).
5. **Remove shadowed duplicate campaign routes.**

---

*This is an audit only. No code, database, migration, or extraction changes were made.*