# PHASE 8.22C — Verification Extraction Readiness Audit

**Status:** AUDIT ONLY — No code, database, route, or table changes made.
**Date:** 2026-08-10
**Canonical Owner:** `trust-reputation-engine.js` (Gen 5)
**Scope:** Determine exactly what remains before Verification & Trust can be extracted.

---

## 1. REMAINING ROUTE INVENTORY

### 1.1 Verification Routes (server.js inline — Gen 1/2/3)

| Route | Method | Auth | Gen | Table(s) | Line(s) |
|-------|--------|------|-----|----------|---------|
| `/api/verification/request` | POST | auth | Gen 2 | verification_types, verification_requests_v2, verification_logs | 795 |
| `/api/verification/upload` | POST | auth + multer | Gen 2 | verification_requests_v2, verification_documents | 840 |
| `/api/verification/status` | GET | auth | Gen 2 | verification_requests_v2, verification_documents | 901 |
| `/api/admin/verification` | GET | admin | Gen 2 | verification_requests_v2, users, verification_types | 927 |
| `/api/admin/verification/:id/approve` | PATCH | admin | Gen 2 | verification_requests_v2, verification_documents, verification_logs | 961 |
| `/api/admin/verification/:id/reject` | PATCH | admin | Gen 2 | verification_requests_v2, verification_documents, verification_logs | 997 |
| `/api/trust-score/:advertiserId` | GET | - | Advertiser | trust-reputation-service | 1036 |
| `/api/verification/status` | GET | auth | Gen 1 | advertisers, verification_requests | 1064 (**SHADOWED**) |
| `/api/my-verification-status` | GET | auth | Gen 1 | advertisers, verification_requests | 1117 |
| `/api/verification/submit` | POST | auth + multer | Gen 1 | advertisers, verification_requests, verification_notifications | 1168 |
| `/api/verification-request` | POST | auth + multer | Gen 1 | advertisers, verification_requests, verification_notifications | 1316 (**SHADOWED duplicate**) |
| `/api/verification/notifications` | GET | auth | Gen 1 | verification_notifications, verification_requests | 1422 |
| `/api/verification/notifications/:id/read` | PATCH | auth | Gen 1 | verification_notifications | 1443 |
| `/api/verification/stats` | GET | admin | Gen 1 | verification_requests, advertisers | 1457 |
| `/api/admin/verifications` | GET | admin | Gen 1 | verification_requests, advertisers | 1491 |
| `/api/verification/requests` | GET | admin | Gen 1 | verification_requests, advertisers | 1554 |
| `/api/verification/:id` | GET | admin | Gen 1 | verification_requests, advertisers | 1580 |
| `/api/admin/verification/approve` | POST | admin | Gen 1 | verification_requests, advertisers, verification_notifications | 1602 |
| `/api/admin/verification/reject` | POST | admin | Gen 1 | verification_requests, verification_notifications | 1671 |
| `/api/admin/verification/request-documents` | POST | admin | Gen 1 | verification_requests, verification_notifications | 1727 |
| `/api/verification/review` | POST | admin | Gen 1 | verification_requests, advertisers, verification_notifications | 1783 |
| `/api/advertisers/verified` | GET | - | Gen 1 | advertisers | 1851 |
| `/api/brands/verified` | GET | - | Gen 1 | advertisers | 1883 |
| `/api/admin/verification/:id/brand-badge` | PATCH | admin | Gen 1 | advertisers | 1898 |
| `/api/advertiser-verifications` | POST | auth + multer | Gen 3 | advertiser_verifications | 1924 |
| `/api/advertiser-verifications` | GET | auth | Gen 3 | advertiser_verifications, users | 1973 |
| `/api/advertiser-verifications/:id` | GET | auth | Gen 3 | advertiser_verifications | 1991 |
| `/api/advertiser-verifications/:id/approve` | PATCH | admin | Gen 3 | advertiser_verifications, verification_logs | 2008 |
| `/api/advertiser-verifications/:id/reject` | PATCH | admin | Gen 3 | advertiser_verifications, verification_logs | 2031 |

**Count: 26 verification routes (Gen 1/2/3) still inline in server.js.**

### 1.2 Trust & Moderation Routes (reviews/rankings — server.js inline)

| Route | Method | Auth | Table(s)/Service | Line(s) |
|-------|--------|------|------------------|---------|
| `/api/reviews` | POST | auth | reviews + detectFraud | 2145 |
| `/api/reviews/:id` | PUT | auth | reviews | 2187 |
| `/api/reviews/:id` | DELETE | auth | reviews | 2216 |
| `/api/advertisers/:id/reviews` | GET | - | reviews, users | 2232 |
| `/api/advertisers/:id/trust-score` | GET | - | trust-reputation-service | 2249 |
| `/api/advertisers/rankings` | GET | - | trust-reputation-service | 2262 |
| `/api/admin/reviews/approve` | POST | admin | reviews + calculateTrustScore | 2273 |
| `/api/admin/reviews/hide` | POST | admin | reviews | 2295 |
| `/api/admin/reviews/delete` | POST | admin | reviews | 2315 |
| `/api/reviews/report` | POST | auth | review_reports | 2337 |
| `/api/reviews` | GET | - | reviews (polymorphic) | 2364 |
| `/api/admin/reviews` | GET | admin | reviews, review_reports | 2414 |
| `/api/admin/reviews/:id/approve` | PATCH | admin | reviews + calculateTrustScore | 2443 |
| `/api/admin/reviews/:id/hide` | PATCH | admin | reviews | 2460 |
| `/api/admin/reviews/:id/delete` | PATCH | admin | reviews | 2476 |
| `/api/rankings/advertisers` | GET | - | advertisers, reviews | 2492 |
| `/api/rankings/brands` | GET | - | brands, reviews | 2514 |
| `/api/rankings/products` | GET | - | products, reviews | 2536 |
| `/api/advertisers/:id/rating-stats` | GET | - | reviews | 2558 |
| `/api/products/:id/reviews` | GET | - | reviews (product) | 3388 |
| `/api/reviews` | POST | auth | reviews (product_id, status='approved') | 3368 (**SHADOWED**) |

**Count: 21 trust/moderation/review routes still inline in server.js.**

### 1.3 AI Moderation Route (server.js inline)

| Route | Method | Auth | Line(s) |
|-------|--------|------|---------|
| `/api/ai/moderate-content` | POST | - | 3968 |

### 1.4 Canonical Engine Routes (trust-reputation-engine.js — RETAINED & ACTIVE)

| Route | Method | Auth |
|-------|--------|------|
| `/api/trust/verification/request` | POST | auth |
| `/api/trust/verification/documents` | POST | auth |
| `/api/trust/verification/status` | GET | auth |
| `/api/trust/profile/:id` | GET | - |
| `/api/trust/reviews` | POST | auth |
| `/api/trust/reviews/:userId` | GET | - |
| `/api/trust/score/:id` | GET | - |
| `/api/trust/score/history/:id` | GET | - |
| `/api/trust/tier/:id` | GET | - |
| `/api/trust/snapshots/:id` | GET | - |
| `/api/trust/badges/:id` | GET | - |
| `/api/admin/trust/verifications` | GET | admin |
| `/api/admin/trust/verifications/:id/approve` | POST | admin |
| `/api/admin/trust/verifications/:id/reject` | POST | admin |
| `/api/admin/trust/verifications/:id/request-docs` | POST | admin |
| `/api/admin/trust/fraud-events` | GET | admin |
| `/api/admin/trust/reviews` | GET | admin |
| `/api/admin/trust/reviews/:id/approve` | POST | admin |
| `/api/admin/trust/events` | GET | admin |

**Count: 19 canonical engine routes (already modularized).**

### 1.5 Marketplace Moderation Routes (marketplace-moderation.js — already modularized)

| Route | Method |
|-------|--------|
| `/api/reports` | POST |
| `/api/reports` | GET |
| `/api/reports/stats` | GET |
| `/api/reports/:id` | GET |
| `/api/reports/:id/status` | PATCH |

**Count: 5 moderation routes (already modularized).**

---

## 2. REMAINING TABLE INVENTORY

### 2.1 Tables Created/Used by Inline server.js Routes (Gen 1/2/3)

| Table | Gen | Used By (routes) | Notes |
|-------|-----|------------------|-------|
| `verification_types` | Gen 2 | `/api/verification/request`, `/api/verification/status`, `/api/admin/verification` | Lookup table |
| `verification_requests_v2` | Gen 2 | `/api/verification/*`, `/api/admin/verification*` | User verification v2 |
| `verification_documents` | Gen 2 | `/api/verification/upload`, `/api/verification/status`, `/api/admin/verification/:id/approve|reject` | Document uploads |
| `verification_logs` | Gen 2 | `/api/verification/request`, `/api/admin/verification/:id/approve|reject`, `/api/advertiser-verifications/:id/approve|reject` | Audit log |
| `verification_requests` | Gen 1 | `/api/verification/status`, `/api/my-verification-status`, `/api/verification/submit`, `/api/verification-request`, `/api/verification/notifications*`, `/api/verification/stats`, `/api/admin/verifications*`, `/api/verification/review` | Advertiser verification (advertiser_id based) |
| `verification_notifications` | Gen 1 | `/api/verification/notifications*`, `/api/verification/submit`, `/api/verification-request`, `/api/admin/verification/approve|reject|request-documents`, `/api/verification/review` | Advertiser notifications |
| `advertiser_verifications` | Gen 3 | `/api/advertiser-verifications*` | Newer cleaner advertiser verification |
| `advertisers` | Gen 1 | `/api/verification/status`, `/api/my-verification-status`, `/api/verification/submit`, `/api/verification/stats`, `/api/admin/verifications*`, `/api/advertisers/verified`, `/api/brands/verified`, `/api/admin/verification/:id/brand-badge`, `/api/verification/review` | Core advertiser table (verified, verification_level, verified_brand) |

### 2.2 Tables Created/Used by Inline Reviews/Moderation Routes

| Table | Used By (routes) | Notes |
|-------|------------------|-------|
| `reviews` | `/api/reviews*`, `/api/advertisers/:id/reviews`, `/api/admin/reviews*`, `/api/rankings/*`, `/api/advertisers/:id/rating-stats`, `/api/products/:id/reviews` | Entity-polymorphic (advertiser_id, brand_id, product_id, ad_id) |
| `review_reports` | `/api/reviews/report`, `/api/admin/reviews` | Review moderation |

### 2.3 Tables Used by trust-reputation-service.js (advertiser trust)

| Table | Used By (service methods) |
|-------|---------------------------|
| `reviews` | calculateTrustScore, detectFraud, getAdvertiserReputation |
| `trust_scores` | calculateTrustScore (INSERT/UPDATE), getAdvertiserRankings, getAdvertiserReputation |
| `reputation_badges` | awardBadges, getAdvertiserReputation |
| `fraud_flags` | calculateTrustScore, detectFraud |
| `advertisers` | calculateTrustScore, getAdvertiserReputation |
| `ads` | calculateTrustScore, getAdvertiserRankings |
| `brand_followers` | getAdvertiserRankings |
| `brands` | getAdvertiserRankings |
| `users` | detectFraud, getAdvertiserReputation |

### 2.4 Tables Owned by Canonical Engine (trust-reputation-engine.js)

`account_types`, `verification_requests` (level-based), `verification_history`, `verification_documents`, `trust_reviews`, `trust_audit_logs`, `fraud_events`, `badges`, `user_badges`, `trust_score_history`, `reputation_snapshots`

### 2.5 Deprecated/Unused Tables (no active owner after 8.22B)

| Table | Status |
|-------|--------|
| `verification_badges` | DEPRECATED (Gen 4 archived, schema present) |
| `reputation_badges` | ACTIVE (used by trust-reputation-service) |
| `advertiser_badges` | DEPRECATED (no route usage) |
| `advertiser_reviews` | DEPRECATED (no route usage) |
| `advertiser_trust_scores` | DEPRECATED (no route usage) |
| `advertiser_verification` (singular) | UNUSED (vs plural `advertiser_verifications`) |
| `ratings_summary` | UNUSED (summary table) |

---

## 3. REMAINING DEPENDENCY GRAPH

### 3.1 Inline Helpers (must be extracted before modularization)

| Dependency | Source | Used By | Extraction Blocker? |
|-----------|--------|---------|---------------------|
| `upload` (multer diskStorage) | server.js (inline, ~line 50) | `/api/verification/upload`, `/api/verification/submit`, `/api/verification-request`, `/api/advertiser-verifications` | **YES — must be extracted to `src/utils/upload.js`** |
| `createNotification` | server.js (inline) | Gen 1/2/3 approval/rejection, review creation | **YES — must be extracted** |
| `createVerificationNotification` | server.js (inline, line 1053) | Gen 1 admin routes | **YES — must be extracted** |
| `requireRole("admin")` | server.js (inline) | All admin routes | **YES — must be extracted** |
| `pool` (shim) | `./db.js` | All inline routes + trust-reputation-service | Standardize on `db` or pool |
| `db` (better-sqlite3) | `./db.js` | engine, marketplace-moderation | Standardize |

### 3.2 Cross-Domain Dependencies

| Dependency | Direction | Detail |
|-----------|-----------|--------|
| `users` table | Trust → Users | user_id, role, full_name, created_at |
| `advertisers` table | Trust → Ads | verified, verification_level, verification_date, verified_brand |
| `brands` table | Trust → Brands | verified column, rankings |
| `products` table | Trust → Products | product reviews/rankings |
| `ads` table | Trust → Ads | ads quality metrics, report joins |
| `brand_followers` table | Trust → Brands | rankings followers count |
| `notifications` | Trust → Communications | createNotification on approve/reject |
| `uploads/verification/` | Trust → Storage/FS | file system for document uploads |
| `audit_logs` table | Trust → Audit | computeTrustScore activity |

---

## 4. REMAINING SCHEMA ISSUES

| Issue | Severity | Detail |
|-------|----------|--------|
| `verification_requests` table — 3 conflicting schemas | **CRITICAL** | Gen 1 (advertiser_id, company_name, commercial_register...), Gen 4 (user_id, verification_type, document_url), Gen 5 (user_id, verification_type, level, status). Engine's `ensureSchema()` migrates pre-existing table to add columns, but the Gen 1 `advertiser_id` column and Gen 5 `user_id` column coexist. |
| `verification_documents` table — 3 conflicting schemas | **CRITICAL** | Gen 2 (verification_request_id, user_id, document_type, document_url), Gen 5 (request_id, document_type, file_path, document_hash). Engine creates its own schema; Gen 2 routes use it with different column names. |
| `user_badges` table — 2 conflicting schemas | **HIGH** | Gen 4 (entity_type, entity_id, is_active) vs Gen 5 (badge_id UNIQUE(user_id, badge_id)). Currently only Gen 5 schema persists (Gen 4 archived). |
| `trust_scores` table — 3 conflicting schemas | **HIGH** | trust-reputation-service writes `(advertiser_id, trust_score, average_rating, ...)`; engine does NOT use trust_scores (uses users.trust_score instead). |
| `reviews` entity polymorphism | **MEDIUM** | `reviews` table used for advertisers, brands, products, AND ads (advertiser_id, brand_id, product_id, ad_id all possible). Complicates extraction. |
| `verification_requests` FK mismatch | **MEDIUM** | Gen 1 uses `advertiser_id` FK; Gen 5 uses `user_id` FK. Advertiser id and user id may differ. |

---

## 5. REMAINING SHADOWED ROUTES

| Shadowed Route | Definition 1 (unreachable) | Definition 2 (serves) |
|----------------|---------------------------|------------------------|
| `GET /api/verification/status` | Line 1064 (Gen 1, advertisers/verification_requests) | Line 901 (Gen 2, verification_requests_v2/verification_documents) — **serves** |
| `POST /api/verification-request` | Line 1316 (Gen 1 legacy) | Only definition — **serves** (legacy) |
| `POST /api/reviews` | Line 3368 (product review, status='approved') | Line 2145 (advertiser review, status='pending') — **serves** |

**Note:** The Gen 4 shadowed routes (`/api/verification/request`, `/api/verification/status`, `/api/admin/verification`, `/api/verification/documents`, `/api/trust-score/:id`) **were removed** in Phase 8.22B. The remaining shadowing is within Gen 1/2/3.

---

## 6. REMAINING DEAD CODE

| Item | Reason | Est. Lines |
|------|--------|-----------|
| `GET /api/verification/status` (line 1064, Gen 1) | Shadowed by line 901 Gen 2 — unreachable | ~50 |
| `POST /api/verification-request` (line 1316, Gen 1 legacy) | Duplicate of `/api/verification/submit` | ~105 |
| `GET /api/verification/requests` (line 1554, Gen 1 legacy) | Duplicate of `/api/admin/verifications` | ~25 |
| `POST /api/verification/review` (line 1783, Gen 1 legacy) | Duplicate of `/api/admin/verification/approve|reject` | ~65 |
| `POST /api/admin/reviews/approve` (line 2273) | Duplicate of `PATCH /api/admin/reviews/:id/approve` (line 2443) | ~20 |
| `POST /api/admin/reviews/hide` (line 2295) | Duplicate of `PATCH /api/admin/reviews/:id/hide` (line 2460) | ~18 |
| `POST /api/admin/reviews/delete` (line 2315) | Duplicate of `PATCH /api/admin/reviews/:id/delete` (line 2476) | ~18 |
| `verification_badges`, `advertiser_badges`, `advertiser_reviews`, `advertiser_trust_scores` tables | DEPRECATED, no active owner | (DB) |
| `migrations/create_advertiser_verification.sql`, `create_advertiser_trust_scores.sql`, `create_advertiser_badges.sql`, `create_advertiser_reviews.sql` | UNUSED migrations | ~100 |
| `ratings_summary` table | UNUSED summary table | (DB) |
| `trust-reputation-service.js` `calculateTrustScore` INSERT into `trust_scores` | Writes to wrong schema (advertiser_id vs engine's users.trust_score) | ~40 |

---

## 7. EXTRACTION BOUNDARY

### What CAN be extracted (with shared-helper extraction first):

**A. Verification module** (`src/modules/verification/`)
- Gen 3 `advertiser-verifications` routes (cleanest, self-contained) — **READY**
- Gen 2 `verification_requests_v2` routes (clean tables, needs multer + createNotification extraction) — **PARTIALLY READY**
- Gen 1 legacy verification routes (fold into canonical, after de-duplication) — **BLOCKED until de-dup**

**B. Reviews/Moderation module** (`src/modules/reviews/`)
- Advertiser review routes + trust-reputation-service — **PARTIALLY READY** (entity polymorphism to resolve)
- Review moderation routes (admin approve/hide/delete, report) — **PARTIALLY READY**
- Rankings routes (advertisers/brands/products) — **PARTIALLY READY** (cross-entity)

**C. AI Moderation**
- `/api/ai/moderate-content` — **READY** (standalone, no table dependency)

**D. Canonical engine** (`trust-reputation-engine.js` → `src/modules/verification-trust/`)
- Already modularized as own router — **READY** (just relocate file)

### What BLOCKS extraction:
1. **Inline helpers** (`upload`, `createNotification`, `createVerificationNotification`, `requireRole`) — must be extracted to `src/utils/` first
2. **Schema conflicts** (`verification_requests`, `verification_documents`, `user_badges`, `trust_scores`) — must be reconciled
3. **Reviews entity polymorphism** (advertiser/brand/product/ad) — must be resolved
4. **Dual DB access** (`db` vs `pool`) — must be standardized

---

## 8. ESTIMATED LINES REMOVABLE

| Area | Est. Lines |
|------|-----------|
| Gen 1 legacy verification routes (server.js: 1064-1919, minus shadowed) | ~600 |
| Gen 1 shadowed/duplicate routes | ~245 |
| Gen 2 verification routes (server.js: 795-1033) | ~240 |
| Gen 3 advertiser-verifications routes (server.js: 1924-2050) | ~130 |
| Advertiser review routes (server.js: 2145-2489) | ~345 |
| Ranking routes (server.js: 2492-2597) | ~105 |
| Product review routes (server.js: 3368-3392) | ~25 |
| AI moderation route (server.js: 3968) | ~20 |
| Duplicate admin review POST routes | ~56 |
| `createVerificationNotification` helper | ~10 |
| **Subtotal — server.js inline routes** | **~1,776** |
| `trust-reputation-service.js` (move to module, not delete) | (383, relocated) |
| Dead advertiser_* migrations | ~100 |
| **Estimated total removable from server.js** | **≈ 1,776 lines** |

**server.js current size:** 5,414 lines. Post-extraction estimate: **~3,640 lines** (−1,776).

---

## 9. SAFE EXTRACTION ORDER

> **Precondition:** Extract shared helpers first (multer `upload`, `createNotification`, `createVerificationNotification`, `requireRole`) to `src/utils/`.

1. **Extract `trust-reputation-service.js`** → `src/modules/reviews/` (cleanest, self-contained, low risk). Resolve `trust_scores` schema coupling.
2. **Extract `marketplace-moderation.js`** → `src/modules/moderation/` (`/api/reports*` — already a standalone router).
3. **Extract Gen 3 `advertiser-verifications` routes** → `src/modules/verification/` (cleanest verification system).
4. **Extract Gen 2 `verification_requests_v2` routes** → `src/modules/verification/` (user verification).
5. **Extract reviews/moderation routes** → `src/modules/reviews/` (advertiser reviews + admin moderation + rankings). Resolve entity polymorphism via `entity_type`+`entity_id`.
6. **Extract AI moderation route** → `src/modules/moderation/` or `src/modules/ai/`.
7. **Delete Gen 1 legacy verification routes** (fold into canonical verification module).
8. **Relocate `trust-reputation-engine.js`** → `src/modules/verification-trust/` (canonical owner, already a standalone router).
9. **Delete dead advertiser_* migrations** and deprecated tables (requires DB migration — deferred).
10. **Reconcile table schemas** (`verification_requests`, `verification_documents`, `user_badges`, `trust_scores`) to one canonical schema (requires careful migration — deferred per rules).

---

## 10. FINAL GO/NO-GO VERDICT

### Classification: **PARTIALLY READY** (progressed from BLOCKED in Phase 8.22)

### What has been resolved since 8.22 (via 8.22B consolidation):
- ✅ Broken Gen 4 `verification-trust-service.js` — **archived**
- ✅ Destructive migration `apply-enterprise-verification-trust.js` — **disabled/archived**
- ✅ Gen 4 shadowed routes — **removed**
- ✅ Dead advertiser reputation scripts — **archived**
- ✅ Canonical owner established (`trust-reputation-engine.js`)

### What REMAINS before full extraction:
1. **Extract inline helpers** (multer `upload`, `createNotification`, `createVerificationNotification`, `requireRole`) — **BLOCKER**
2. **Reconcile table schemas** (`verification_requests`, `verification_documents`, `user_badges`, `trust_scores`) — **BLOCKER (schema conflict)**
3. **Resolve reviews entity polymorphism** (advertiser/brand/product/ad) — **BLOCKER (schema/design)**
4. **Standardize DB access** (`db` vs `pool` shim) — **BLOCKER (architecture)**
5. **Delete Gen 1 legacy verification routes** (after de-dup) — **BLOCKER (route shadowing/dead code)**

### Verdict
**🔶 PARTIALLY READY — GO for the low-risk extraction phases, NO-GO for the full extraction until schema reconciliation is complete.**

The domain is **safe to begin extraction** in the following order:
- **GO NOW:** Extract `trust-reputation-service.js` (reviews module), `marketplace-moderation.js` (moderation module), Gen 3 `advertiser-verifications`, Gen 2 `verification_requests_v2`, AI moderation route, and relocate the canonical engine.
- **NO-GO UNTIL SCHEMA RECONCILIATION:** Delete Gen 1 legacy routes, reconcile `verification_requests`/`verification_documents`/`user_badges`/`trust_scores` schemas, resolve reviews entity polymorphism.

**Estimated lines removable once fully extracted: ≈ 1,776 lines from server.js** (plus ~383 lines relocated in trust-reputation-service.js, and ~100 lines of dead migrations).

---

*End of Phase 8.22C audit — no code, database, route, or table changes were made.*
