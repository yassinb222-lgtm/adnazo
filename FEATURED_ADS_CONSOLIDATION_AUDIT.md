# FEATURED ADS CONSOLIDATION AUDIT

**Phase:** 8.20 — Featured Ads Consolidation Audit (AUDIT ONLY)
**Type:** Audit only. Zero code, migration, route, or database changes.
**Date:** 2026-08-10
**Predecessors:** `PHASE_8_19_ADS_EXTRACTION_REPORT.md` (8.19)

---

## 1. Executive Summary

The Featured Ads domain has **two parallel storage systems** with overlapping but inconsistent behavior:

1. **`ads.is_featured`** (boolean column on the `ads` table) — used by the raw feature/unfeature routes (now in `src/modules/ads/ads-management-routes.js`).
2. **`featured_ads` table** (with `priority_level`, `expires_at`) — used by `subscriptionMonetizationService.featureAd` / `getFeaturedAds`.

**Canonical source of truth:** The **`featured_ads` table** (richer schema: `priority_level`, `expires_at`, supports scheduled/promoted featured ads).

**Key finding:** The two systems write to **different storage** but are exposed via the **same routes** (`POST /api/ads/:id/feature`), creating a shadowing conflict. The `subscriptionMonetizationService.featureAd` route (in the "Enterprise Subscription & Monetization System API" section) is **shadowed** by the ads-management module feature route (mounted first). This means the **`featured_ads` table is never written to** by the active route — only `ads.is_featured` is.

---

## 2. Full Dependency Graph

```
Featured Ads Domain
├── ads.is_featured (boolean column)
│   ├── src/modules/ads/ads-management-routes.js
│   │   ├── POST /api/ads/:id/feature (ACTIVE - mounted first)
│   │   └── POST /api/ads/:id/unfeature
│   │   └── Depends: getUserSubscription (subscription-helpers)
│   ├── server.js "Enterprise Subscription & Monetization System API"
│   │   └── POST /api/ads/:id/feature (SHADOWED - subscriptionMonetizationService.featureAd)
│   │   └── GET /api/featured-ads (subscriptionMonetizationService.getFeaturedAds)
│   │   └── POST /api/ads/:id/pin (subscriptionMonetizationService.pinAd)
│   │   └── GET /api/pinned-ads (subscriptionMonetizationService.getPinnedAds)
│   └── GET /api/featured-ads (reads from featured_ads table, NOT ads.is_featured)
├── featured_ads table (priority_level, expires_at)
│   ├── subscriptionMonetizationService.featureAd (SHADOWED route)
│   ├── subscriptionMonetizationService.getFeaturedAds (ACTIVE GET /api/featured-ads)
│   └── subscription-monetization-service.js
├── featured-ads-service.js (ARCHIVED to archive/ in Phase 8.11 - DEAD)
├── subscriptionMonetizationService
│   ├── featureAd, getFeaturedAds, pinAd, getPinnedAds, createCoupon, getCoupons
│   └── Used by subscription module + server.js Enterprise section
└── advertising-network-service
    ├── createSponsoredAd, createPremiumAd, getSponsoredAds, getPremiumAds
    └── advertising-network module (Phase 8.11)
```

---

## 3. Storage Comparison Matrix

| Feature | `ads.is_featured` | `featured_ads` table |
|---------|-------------------|----------------------|
| Column/Table | `ads.is_featured` (boolean) | `featured_ads` (id, ad_id, user_id, priority_level, expires_at, created_at) |
| Write path | ads-management module feature/unfeature | `subscriptionMonetizationService.featureAd` (shadowed) |
| Read path | (no dedicated read route) | `subscriptionMonetizationService.getFeaturedAds` → `GET /api/featured-ads` |
| `priority_level` | ❌ NOT SUPPORTED | ✅ **SUPPORTED** |
| `expires_at` | ❌ NOT SUPPORTED | ✅ **SUPPORTED** |
| Scheduling | ❌ No | ✅ Yes (expires_at) |
| Promotion tiering | ❌ No | ✅ Yes (priority_level) |
| Active writer | ✅ **ACTIVE** (module) | ❌ **SHADOWED** (never written) |
| Active reader | ⚠️ Partial (no dedicated route) | ✅ **ACTIVE** (GET /api/featured-ads) |

**Critical inconsistency:** The active writer (`ads.is_featured`) and the active reader (`featured_ads` table) are **disconnected**. `GET /api/featured-ads` reads from `featured_ads` but the active feature route writes to `ads.is_featured` — so **featured ads set via the active route are NOT returned by `GET /api/featured-ads`**.

---

## 4. Route Inventory

| Route | Method | Owner | Storage | Status |
|-------|--------|-------|---------|--------|
| `/api/ads/:id/feature` | POST | ads-management module | `ads.is_featured` | **ACTIVE** |
| `/api/ads/:id/unfeature` | POST | ads-management module | `ads.is_featured` | **ACTIVE** |
| `/api/ads/:id/feature` | POST | subscriptionMonetizationService | `featured_ads` | **SHADOWED** |
| `/api/ads/:id/pin` | POST | subscriptionMonetizationService | `pinned_ads` | **ACTIVE** |
| `/api/featured-ads` | GET | subscriptionMonetizationService | `featured_ads` | **ACTIVE** |
| `/api/pinned-ads` | GET | subscriptionMonetizationService | `pinned_ads` | **ACTIVE** |
| `/api/coupons` | POST/GET | subscriptionMonetizationService | `coupons` | **ACTIVE** |
| `/api/sponsored-ads` | GET/POST | advertising-network module | `sponsored_ads` | **ACTIVE** |
| `/api/premium-ads` | GET/POST | advertising-network module | `premium_ads` | **ACTIVE** |

**Routes involved: 9** (6 featured/promotion-related, 3 sponsored/premium).

---

## 5. Service Inventory

| Service | Functions | Featured Ads Role |
|---------|-----------|-------------------|
| `subscriptionMonetizationService` | `featureAd`, `getFeaturedAds`, `pinAd`, `getPinnedAds`, `createCoupon`, `getCoupons` | **Canonical** featured/pinned/coupons |
| `advertisingNetworkService` | `createSponsoredAd`, `createPremiumAd`, `getSponsoredAds`, `getPremiumAds` | Sponsored/premium |
| `campaignService` | (campaign analytics) | No featured role |
| `featured-ads-service.js` | (promotions, featured analytics) | **DEAD** (archived Phase 8.11) |

**Services involved: 4** (2 active, 1 partially active, 1 dead).

---

## 6. Duplicate Logic Inventory

| Duplicate | Impl A | Impl B | Location |
|-----------|--------|--------|----------|
| Feature an ad | `ads.is_featured` (module) | `featured_ads` table (service) | Two writers, same route |
| Get featured ads | (none for ads.is_featured) | `getFeaturedAds` (featured_ads) | Reader only reads featured_ads |
| Featured ads consolidation | archived `featured-ads-service.js` | subscriptionMonetizationService | Dead vs active |

**Duplicate implementations: 2** (feature write path; featured-ads consolidation logic).

---

## 7. Dead Code Inventory

| Dead Item | Location | Reason |
|-----------|----------|--------|
| `featured-ads-service.js` | `archive/featured-ads-service.js` | Archived Phase 8.11 (0 references) |
| `subscriptionMonetizationService.featureAd` route | server.js "Enterprise Subscription & Monetization System API" | **Shadowed** by ads-management module feature route |
| `notifyNewAdvertisement` helper | server.js | Orphaned (only used by moved POST /api/ads) |

**Dead code items: 3.**

---

## 8. Canonical Ownership Recommendation

**Canonical source of truth: `featured_ads` table** (via `subscriptionMonetizationService`).

**Rationale:**
1. Richer schema (`priority_level`, `expires_at`) — supports promotion tiering and scheduling.
2. `getFeaturedAds` (reader) already uses it.
3. `subscriptionMonetizationService` is the canonical monetization owner.
4. `ads.is_featured` is a legacy boolean with no scheduling/tiering capability.

**Recommended owner:** `subscriptionMonetizationService` should own the **write** path (feature/unfeature) to align with the **read** path (`getFeaturedAds`).

---

## 9. Safe Migration Plan

1. **Make `subscriptionMonetizationService.featureAd` the active route** (move ads-management module's feature/unfeature to delegate to `subscriptionMonetizationService`, OR move the subscriptionMonetizationService feature route before the module).
2. **Update `unfeature`** to remove from `featured_ads` table (not just `ads.is_featured`).
3. **Backfill** existing `ads.is_featured` rows into `featured_ads` (one-time data migration).
4. **Deprecate `ads.is_featured`** after confirming all readers use `featured_ads`.
5. **Keep `ads.is_featured`** as a read-only mirror (or remove after full migration).

**No migration executed in this phase.**

---

## 10. Rollback Plan

1. **Revert** the feature/unfeature routes to write `ads.is_featured` (restore module as writer).
2. **Restore** the `subscriptionMonetizationService.featureAd` route to shadowed state.
3. **Keep `ads.is_featured`** column (no schema removal).
4. **No data loss** — both storage systems coexist; rollback only changes which writer is active.

---

## 11. Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Feature data inconsistency (writer ≠ reader) | **HIGH** | Canonical ownership consolidation |
| `featized_ads` table never written (shadowed) | **HIGH** | Make service featureAd active |
| Dual-storage divergence | **HIGH** | Backfill + deprecate ads.is_featured |
| Sponsored/premium unaffected | **NONE** | They use separate tables |
| Migration risk | **MEDIUM** | Idempotent backfill, no schema removal |
| Rollback risk | **LOW** | Both storage systems retained |

---

## 12. Final Recommendation

**Consolidate on `featured_ads` table via `subscriptionMonetizationService`.**

1. **Make `subscriptionMonetizationService.featureAd` the canonical writer** (resolve the shadowing — the service route should be active).
2. **Update the ads-management module's feature/unfeature** to delegate to `subscriptionMonetizationService` (or remove the raw `ads.is_featured` writes).
3. **Backfill** `featured_ads` from existing `ads.is_featured` rows.
4. **Deprecate `ads.is_featured`** as the write source (keep column as read-only mirror initially).
5. **Remove the dead `featured-ads-service.js`** (after consolidation complete).

---

## Also Reported

| Metric | Value |
|--------|-------|
| **Routes involved** | **9** (6 featured/promotion + 3 sponsored/premium) |
| **Services involved** | **4** (2 active, 1 partial, 1 dead) |
| **Duplicate implementations** | **2** (feature write path, consolidation logic) |
| **Estimated server.js reduction after consolidation** | **~150-250 lines** (remove shadowed feature route + dead service references) |
| **Extraction readiness status** | **PARTIALLY READY** — featured-ads routes are ready to extract once canonical ownership is resolved (Phase 8.20+). |

---

*Audit only. No code, migration, route, or database changes were made. No payment, enterprise, or verification changes.*