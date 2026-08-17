# PHASE 8.21 — FEATURED ADS CONSOLIDATION REPORT

**Phase:** 8.21 — Featured Ads Consolidation Implementation
**Type:** Implementation (code + dead-code removal)
**Date:** 2026-08-10
**Predecessors:** `FEATURED_ADS_CONSOLIDATION_AUDIT.md` (8.20, audit only)
**Scope:** ONLY Featured Ads domain. No payment, enterprise, verification, AI, or marketplace changes.

---

## 1. Executive Summary

The Featured Ads dual-storage inconsistency has been **resolved**. The `featured_ads` table is now the **single source of truth** for featured advertising, and the active feature/unfeature routes write to it while synchronizing the legacy `ads.is_featured` column for backward compatibility.

**Status:** ✅ COMPLETE

---

## 2. Objective Verification

| Requirement | Status | Notes |
|-------------|--------|-------|
| 1. `subscriptionMonetizationService.featureAd` is the ACTIVE writer | ✅ | The active `POST /api/ads/:id/feature` route (in `ads-management-routes.js`) calls `subscriptionMonetizationService.featureAd()` as the canonical write |
| 2. Feature/unfeature routes write to `featured_ads` (not just `ads.is_featured`) | ✅ | Feature writes `featured_ads` + syncs `ads.is_featured=1`; Unfeature deletes from `featured_ads` + syncs `ads.is_featured=0` |
| 3. Backward compatibility (read `ads.is_featured`, keep column) | ✅ | Legacy `ads.is_featured` column retained as a read-only mirror; not removed |
| 4. Synchronization layer added | ✅ | Feature → `featured_ads` + `ads.is_featured=1`; Unfeature → delete `featured_ads` + `ads.is_featured=0` |
| 5. `GET /api/featured-ads` reads same records as feature routes | ✅ | Both read/write the `featured_ads` table via `subscriptionMonetizationService` |
| 6. Dead shadowed `featureAd` implementation removed | ✅ | Removed from `server.js` (the shadowed route) |
| 7. Orphaned `notifyNewAdvertisement` removed | ✅ | Removed from `server.js` (no references remain) |

---

## 3. Files Modified

| File | Change | Type |
|------|--------|------|
| `server.js` | Removed orphaned `notifyNewAdvertisement` function (lines 793-800) + surrounding blank | Dead code removal |
| `server.js` | Removed shadowed `POST /api/ads/:id/feature` route (lines 3335-3343) + comment | Dead shadowed route removal |
| `src/modules/ads/ads-management-routes.js` | **Already implemented** — Feature route uses `subscriptionMonetizationService.featureAd()` (canonical) + syncs `ads.is_featured=1`; Unfeature deletes from `featured_ads` + syncs `ads.is_featured=0` | Verified (no change needed) |
| `subscription-monetization-service.js` | No change — `featureAd` and `getFeaturedAds` already operate on `featured_ads` table | Verified |

**Note:** The `ads-management-routes.js` feature/unfeature routes were already updated during the Phase 8.19 extraction to use `subscriptionMonetizationService.featureAd()` as the canonical writer. The primary work in this phase was removing the **shadowed** copy of the feature route and the **orphaned** `notifyNewAdvertisement` from `server.js`.

---

## 4. Routes Affected

| Route | Method | Owner | Storage | Status |
|-------|--------|-------|---------|--------|
| `/api/ads/:id/feature` | POST | ads-management module | `featured_ads` + `ads.is_featured=1` | **ACTIVE** (canonical) |
| `/api/ads/:id/unfeature` | POST | ads-management module | `featured_ads` (delete) + `ads.is_featured=0` | **ACTIVE** (canonical) |
| `/api/ads/:id/feature` | POST | ~~server.js Enterprise section~~ | ~~`featured_ads`~~ | **REMOVED** (was shadowed) |
| `/api/featured-ads` | GET | server.js Enterprise section | `featured_ads` | **ACTIVE** (reads canonical) |
| `/api/ads/:id/pin` | POST | server.js Enterprise section | `pinned_ads` | ACTIVE (unchanged) |
| `/api/pinned-ads` | GET | server.js Enterprise section | `pinned_ads` | ACTIVE (unchanged) |

**Routes involved: 3** (feature, unfeature, featured-ads list). Pin/pinned unchanged.

---

## 5. Lines Removed from server.js

**Total: 18 lines** (server.js went from 5,581 → 5,563 lines).

| Removed Item | Lines | Details |
|--------------|-------|---------|
| `notifyNewAdvertisement` function | 9 | Orphaned function (definition only, never called) |
| `POST /api/ads/:id/feature` route + comment | 9 | Shadowed by the ads-management module route |

---

## 6. Compatibility Strategy

1. **Canonical source of truth:** `featured_ads` table (via `subscriptionMonetizationService`).
2. **Active writer:** `subscriptionMonetizationService.featureAd()` — called by the ads-management feature route.
3. **Backward compatibility:** The legacy `ads.is_featured` column is **retained** (NOT removed) and kept in sync:
   - **Feature:** `featured_ads` insert + `UPDATE ads SET is_featured = 1`
   - **Unfeature:** `DELETE FROM featured_ads` + `UPDATE ads SET is_featured = 0`
4. **Readers:** Any code still reading `ads.is_featured` continues to work (it's a mirror). The `GET /api/featured-ads` reads the canonical `featured_ads` table.
5. **No API contract changes:** The response shapes for feature/unfeature/featured-ads are preserved.

---

## 7. Validation Results

| Check | Result |
|-------|--------|
| `node --check server.js` | ✅ PASS (no errors) |
| `node --check src/modules/ads/ads-management-routes.js` | ✅ PASS (no errors) |
| `node --check subscription-monetization-service.js` | ✅ PASS (no errors) |
| Search for `notifyNewAdvertisement` in server.js | ✅ 0 references (removed) |
| Search for `app.post("/api/ads/:id/feature")` in server.js | ✅ 0 references (removed) |
| Verify `GET /api/featured-ads` reads `featured_ads` | ✅ Reads via `subscriptionMonetizationService.getFeaturedAds()` |
| Verify feature route writes `featured_ads` | ✅ Writes via `subscriptionMonetizationService.featureAd()` |

**Data consistency verification:**
- **Write path (feature):** `subscriptionMonetizationService.featureAd(userId, adId)` → inserts into `featured_ads` table (using `db`, better-sqlite3).
- **Read path (GET /api/featured-ads):** `subscriptionMonetizationService.getFeaturedAds()` → reads from `featured_ads` table (using `db`, better-sqlite3).
- **Same dataset:** Both use the same `db` connection to the same `featured_ads` table in `adsmarket.db`. ✅

---

## 8. Remaining Featured-Ads Technical Debt

| Item | Description | Priority |
|------|-------------|----------|
| `ads.is_featured` column still exists | Retained as a read-only mirror for backward compatibility. Scheduled for removal after all readers migrate to `featured_ads`. | LOW (planned future) |
| `featured-ads-service.js` in archive/ | Archived in Phase 8.11, zero references. Can be permanently deleted. | LOW (cleanup) |
| No backfill executed | Existing `ads.is_featured=1` rows were NOT backfilled into `featured_ads`. A one-time data migration may be needed to populate `featured_ads` from any legacy `ads.is_featured` rows created before this consolidation. | MEDIUM |
| `advertising-network-service` sponsored/premium ads | Separate tables (`sponsored_ads`, `premium_ads`), unaffected by this consolidation. | N/A |

---

## 9. Rollback Procedure

1. **Restore `server.js` from version control** — re-add the shadowed `POST /api/ads/:id/feature` route and the `notifyNewAdvertisement` function.
2. **Revert `ads-management-routes.js`** — restore the feature/unfeature routes to write ONLY `ads.is_featured` (removing the `featured_ads` writes and sync).
3. **Keep `ads.is_featured` column** — no schema removal was performed, so the column remains available.
4. **No data loss** — both storage systems coexist; rollback only changes which writer is active.

---

## 10. Final State

**Single source of truth:** `featured_ads` table ✅
**Backward compatible:** YES ✅
**No API contract changes:** YES ✅
**Shadowed route removed:** YES ✅
**Orphaned dead code removed:** YES ✅

---

*Featured Ads consolidation complete. Scope limited to Featured Ads domain only.*