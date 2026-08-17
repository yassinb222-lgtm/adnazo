# PHASE 8.22 — Verification & Trust Domain Audit

**Status:** AUDIT ONLY — No code, database, or route changes made.
**Date:** 2026-08-10
**Scope:** Full map & analysis of the Verification & Trust domain prior to extraction.

---

## 1. EXECUTIVE SUMMARY

The Verification & Trust domain is the **most fragmented and duplicated domain** in the codebase. It contains **at least 5 parallel verification systems**, **4 parallel trust/badge systems**, and **multiple conflicting database schemas** for the same logical tables (`verification_requests`, `verification_documents`, `trust_scores`, `user_badges`). Several services are **partially broken** (signature mismatches between service API and route callers), and one migration (`apply-enterprise-verification-trust.js`) **destructively drops tables** that other systems depend on.

**FINAL VERDICT: BLOCKED** — extraction cannot proceed until the domain is consolidated and de-conflicted.

---

## 2. DATABASE ACCESS PATTERNS

The entire app uses a **single SQLite database** (`adsmarket.db`) via two access abstractions in `db.js`:

| Pattern | API | Used By |
|---------|-----|---------|
| `db` (better-sqlite3 direct) | `.prepare().run()/.get()/.all()`, synchronous | `trust-reputation-engine.js`, `verification-trust-service.js`, all `apply-*` scripts |
| `pool` (shim) | `.query(sql, params)` returns Promise, converts PostgreSQL `$1` → `?`, `ILIKE` → `LIKE` | `server.js` routes, `trust-reputation-service.js` |

**Extraction blocker:** Any extracted module must standardize on ONE access pattern. The `pool` shim has bugs (e.g., `RETURNING` handling returns `rows` only, not `info`; repeated `$1` placeholders are not expanded correctly for all cases).

---

## 3. ROUTE INVENTORY

### 3.1 Verification Routes (server.js inline — NOT modularized)

| Route | Method | Auth | Table(s) | System Gen |
|-------|--------|------|----------|-----------|
| `/api/verification/request` | POST | auth | verification_types, verification_requests_v2 | Gen 2 |
| `/api/verification/request` | POST | auth | verification_requests | Gen 4 (verificationTrustService) |
| `/api/verification/upload` | POST | auth + multer | verification_requests_v2, verification_documents | Gen 2 |
| `/api/verification/status` | GET | auth | verification_requests_v2, verification_documents | Gen 2 |
| `/api/verification/status` | GET | auth | advertisers, verification_requests | Gen 1 (legacy advertiser) |
| `/api/verification/status` | GET | auth | verification_requests, user_badges, trust_scores | Gen 4 (verificationTrustService) |
| `/api/my-verification-status` | GET | auth | advertisers, verification_requests | Gen 1 legacy |
| `/api/verification/submit` | POST | auth + multer | verification_requests (advertiser) | Gen 1 |
| `/api/verification-request` | POST | auth + multer | verification_requests (advertiser) | Gen 1 legacy |
| `/api/verification/notifications` | GET | auth | verification_notifications, verification_requests | Gen 1 |
| `/api/verification/notifications/:id/read` | PATCH | auth | verification_notifications | Gen 1 |
| `/api/verification/stats` | GET | admin | verification_requests | Gen 1 |
| `/api/admin/verification` | GET | admin | verification_requests_v2 | Gen 2 |
| `/api/admin/verification` | GET | admin | verification_requests (verificationTrustService) | Gen 4 |
| `/api/admin/verification/:id/approve` | PATCH | admin | verification_requests_v2, verification_documents, verification_logs | Gen 2 |
| `/api/admin/verification/:id/approve` | PATCH | admin | verification_requests (verificationTrustService) | Gen 4 |
| `/api/admin/verification/:id/reject` | PATCH | admin | verification_requests_v2, verification_documents, verification_logs | Gen 2 |
| `/api/admin/verification/:id/reject` | PATCH | admin | verification_requests (verificationTrustService) | Gen 4 |
| `/api/admin/verifications` | GET | admin | verification_requests (advertiser) | Gen 1 |
| `/api/verification/requests` | GET | admin | verification_requests (advertiser) | Gen 1 legacy |
| `/api/verification/:id` | GET | admin | verification_requests (advertiser) | Gen 1 |
| `/api/admin/verification/approve` | POST | admin | verification_requests (advertiser) | Gen 1 |
| `/api/admin/verification/reject` | POST | admin | verification_requests (advertiser) | Gen 1 |
| `/api/admin/verification/request-documents` | POST | admin | verification_requests (advertiser) | Gen 1 |
| `/api/verification/review` | POST | admin | verification_requests (advertiser) | Gen 1 legacy |
| `/api/admin/verification/:id/brand-badge` | PATCH | admin | advertisers | Gen 1 |
| `/api/advertiser-verifications` | POST | auth + multer | advertiser_verifications | Gen 3 |
| `/api/advertiser-verifications` | GET | auth | advertiser_verifications | Gen 3 |
| `/api/advertiser-verifications/:id` | GET | auth | advertiser_verifications | Gen 3 |
| `/api/advertiser-verifications/:id/approve` | PATCH | admin | advertiser_verifications, verification_logs | Gen 3 |
| `/api/advertiser-verifications/:id/reject` | PATCH | admin | advertiser_verifications, verification_logs | Gen 3 |
| `/api/verification/documents` | POST | auth | verification_documents (verificationTrustService) | Gen 4 |
| `/api/verification/documents/:requestId` | GET | auth | verification_documents (verificationTrustService) | Gen 4 |
| `/api/my-badges` | GET | auth | user_badges, verification_badges | Gen 4 |
| `/api/search-boost/:id` | GET | - | user_badges, trust_scores, advertisers | Gen 4 |

### 3.2 Trust & Moderation Routes (server.js inline)

| Route | Method | Auth | Table(s) |
|-------|--------|------|----------|
| `/api/reviews` | POST | auth | reviews + detectFraud |
| `/api/reviews/:id` | PUT | auth | reviews |
| `/api/reviews/:id` | DELETE | auth | reviews |
| `/api/reviews` | GET | - | reviews |
| `/api/advertisers/:id/reviews` | GET | - | reviews + users |
| `/api/advertisers/:id/reputation` | GET | - | trust-reputation-service |
| `/api/advertiser-rankings` | GET | - | trust-reputation-service |
| `/api/trust-score/:advertiserId` | GET | - | trust-reputation-service |
| `/api/trust-score/:id` | GET | - | trust_scores + verificationTrustService |
| `/api/reviews/report` | POST | auth | review_reports |
| `/api/admin/reviews` | GET | admin | reviews + review_reports |
| `/api/admin/reviews/approve` | POST | admin | reviews + calculateTrustScore |
| `/api/admin/reviews/hide` | POST | admin | reviews |
| `/api/admin/reviews/delete` | POST | admin | reviews |
| `/api/admin/reviews/:id/approve` | PATCH | admin | reviews + calculateTrustScore |
| `/api/admin/reviews/:id/hide` | PATCH | admin | reviews |
| `/api/admin/reviews/:id/delete` | PATCH | admin | reviews |
| `/api/products/:id/reviews` | GET | - | reviews (product_id) |
| `/api/reviews` (product) | POST | auth | reviews (product_id, status='approved') |

### 3.3 Trust & Verification Routes (trust-reputation-engine.js — own router mounted at `/api`)

| Route | Method | Auth | Tables (own schema) |
|-------|--------|------|---------------------|
| `/api/trust/verification/request` | POST | auth | verification_requests |
| `/api/trust/verification/documents` | POST | auth | verification_documents, fraud_events |
| `/api/trust/verification/status` | GET | auth | users, verification_requests |
| `/api/trust/profile/:id` | GET | - | users, trust_reviews, ads, badges |
| `/api/trust/reviews` | POST | auth | trust_reviews |
| `/api/trust/reviews/:userId` | GET | - | trust_reviews |
| `/api/trust/score/:id` | GET | - | users |
| `/api/trust/score/history/:id` | GET | - | trust_score_history |
| `/api/trust/tier/:id` | GET | - | users |
| `/api/trust/snapshots/:id` | GET | - | reputation_snapshots |
| `/api/trust/badges/:id` | GET | - | user_badges, badges |
| `/api/admin/trust/verifications` | GET | admin | verification_requests |
| `/api/admin/trust/verifications/:id/approve` | POST | admin | verification_requests, users, verification_history |
| `/api/admin/trust/verifications/:id/reject` | POST | admin | verification_requests |
| `/api/admin/trust/verifications/:id/request-docs` | POST | admin | verification_requests |
| `/api/admin/trust/fraud-events` | GET | admin | fraud_events |
| `/api/admin/trust/reviews` | GET | admin | trust_reviews |
| `/api/admin/trust/reviews/:id/approve` | POST | admin | trust_reviews |
| `/api/admin/trust/events` | GET | admin | trust_audit_logs |

---

## 4. SYSTEM GENERATIONS (IDENTIFIED)

### Gen 1 — Legacy Advertiser Verification (server.js inline)
- **Tables:** `verification_requests` (advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, company_certificate, document_url, documents, verification_level, status, admin_notes, reviewed_at, rejection_reason), `verification_notifications`
- **Files:** server.js routes only
- **Upload:** multer `upload.fields([...])` inline
- **Verification levels:** basic / business / premium
- **Status:** **ACTIVE LEGACY** — high duplication, many near-identical endpoints (`/api/verification/submit`, `/api/verification-request`, `/api/advertiser-verifications`)

### Gen 2 — verification_requests_v2 System (server.js inline)
- **Tables:** `verification_types`, `verification_requests_v2`, `verification_documents` (v2), `verification_logs`
- **Files:** server.js routes, migrations `create_verification_types_system.sql`, `recreate_verification_requests_v2.sql`, `recreate_verification_documents_v2.sql`, `recreate_verification_logs_v2.sql`
- **Upload:** multer `upload.fields([national_id, tax_card, ...])`
- **Status:** **ACTIVE**

### Gen 3 — advertiser_verifications (server.js inline)
- **Tables:** `advertiser_verifications` (user_id, verification_level, commercial_registration, tax_document, identity_document, passport_document, notes, verified_at)
- **Files:** server.js routes, migration `create_advertiser_verifications.sql`
- **Status:** **ACTIVE** (newer, cleaner)

### Gen 4 — verificationTrustService (verification-trust-service.js)
- **Tables:** `verification_requests` (user_id, verification_type, document_url, status, admin_notes), `verification_documents`, `trust_scores`, `verification_badges`, `user_badges`
- **Files:** `verification-trust-service.js`, `apply-enterprise-verification-trust.js`, `migrations/create_enterprise_verification_trust.sql`
- **Status:** **BROKEN / DEAD CODE** — signature mismatches: service exports `submitVerificationRequest(userId, type, documentUrl)` but server.js calls `(userId, type, entity_id)`; service exports `getTrustScore(userId)` but server.js calls `getTrustScore(type, id)`. Many routes in server.js call methods that don't exist on the service (e.g., `approveVerificationRequest`, `rejectVerificationRequest`, `calculateTrustScore(type, id)`).

### Gen 5 — trust-reputation-engine.js (own Express router)
- **Tables (own schema):** `account_types`, `verification_requests` (level-based), `verification_history`, `verification_documents`, `trust_reviews`, `trust_audit_logs`, `fraud_events`, `badges`, `user_badges`, `trust_score_history`, `reputation_snapshots`
- **Files:** `trust-reputation-engine.js`, `test/trust-reputation-engine.test.js`
- **Verification levels:** L0–L7 (email→enterprise)
- **Status:** **ACTIVE** — standalone router, but **CONFLICTS** with Gen 4 tables (both create `verification_requests`, `user_badges`, `verification_documents`)

---

## 5. TRUST / REPUTATION / BADGE SYSTEMS (PARALLEL)

| System | Tables | Files | Notes |
|--------|--------|-------|-------|
| Advertiser Trust | `reviews`, `trust_scores`, `reputation_badges`, `fraud_flags` | `trust-reputation-service.js`, `migrations/create_trust_reputation_system.sql` | Used by `/api/reviews*`, `/api/trust-score`, `/api/advertiser-rankings` |
| Engine Trust | `badges`, `user_badges`, `trust_reviews`, `fraud_events`, `trust_score_history`, `reputation_snapshots`, `trust_audit_logs` | `trust-reputation-engine.js` | Own router, own schema |
| Enterprise Trust | `verification_badges`, `user_badges`, `trust_scores` | `verification-trust-service.js`, `apply-enterprise-verification-trust.js` | Destructively DROPs tables |
| Advertiser Reputation (legacy) | `advertiser_reputation`, `advertisers.reputation_score` | `calculate-advertiser-reputation.js`, `update-advertiser-reputation.js`, `apply-advertiser-reputation.js`, `migrations/create_advertiser_reputation.sql` | Standalone scripts, not routed |
| Advertiser Trust/Badges | `advertiser_trust_scores`, `advertiser_badges`, `advertiser_reviews` | `migrations/create_advertiser_trust_scores.sql`, `create_advertiser_badges.sql`, `create_advertiser_reviews.sql` | Parallel advertiser-specific tables |
| Frontend Badge Display | (none) | `src/verification-badges.js` (3 levels: basic/business/premium) | Browser + Node dual export |
| Premium Badge | (none) | `src/premium-badge.js` | Subscription-related |

**Badge table conflicts:** `user_badges` is created by BOTH Gen 4 (enterprise) and Gen 5 (engine) with **different schemas** (Gen 4: `entity_type`, `entity_id`, `is_active`; Gen 5: `badge_id` UNIQUE(user_id, badge_id)). `trust_scores` is created by Gen 4, Gen 5 (as advertiser_id), and the trust-reputation-system with 3 different schemas.

---

## 6. DATABASE TABLE INVENTORY (Verification & Trust)

| Table | Created By | Used By |
|-------|-----------|---------|
| `verification_requests` | Gen 1, Gen 4, Gen 5 (3 conflicting schemas) | server.js, verification-trust-service, engine |
| `verification_requests_v2` | Gen 2 | server.js |
| `verification_documents` | Gen 2, Gen 4, Gen 5 (3 schemas) | server.js, services |
| `verification_types` | Gen 2 | server.js |
| `verification_logs` | Gen 2 | server.js |
| `verification_notifications` | Gen 1 | server.js |
| `verification_history` | Gen 5 | engine |
| `advertiser_verification` | migration | (sparse) |
| `advertiser_verifications` | Gen 3 | server.js |
| `advertiser_reputation` | legacy | scripts |
| `advertiser_trust_scores` | migration | (advertiser-specific) |
| `advertiser_badges` | migration | (advertiser-specific) |
| `advertiser_reviews` | migration | (advertiser-specific) |
| `reviews` | trust-reputation-system | server.js |
| `review_reports` | migration | server.js |
| `ratings_summary` | migration | (summary) |
| `trust_scores` | Gen 4, Gen 5, trust-reputation-system (3 schemas) | services |
| `reputation_badges` | trust-reputation-system | trust-reputation-service |
| `fraud_flags` | trust-reputation-system | trust-reputation-service |
| `fraud_events` | Gen 5 | engine |
| `badges` | Gen 5 | engine |
| `user_badges` | Gen 4, Gen 5 (2 schemas) | services |
| `verification_badges` | Gen 4 | verification-trust-service |
| `trust_reviews` | Gen 5 | engine |
| `trust_audit_logs` | Gen 5 | engine |
| `trust_score_history` | Gen 5 | engine |
| `reputation_snapshots` | Gen 5 | engine |
| `account_types` | Gen 5 | engine |
| `user_reports` | social/moderation | chat/moderation |
| `blocked_users` | social/moderation | chat/moderation |

---

## 7. SHARED HELPERS & MIDDLEWARE DEPENDENCIES

| Dependency | Source | Used By |
|-----------|--------|---------|
| `auth` middleware | `./src/middleware/auth` | all verification/trust routes |
| `requireAdmin` | `./src/middleware/auth` | engine admin routes |
| `requireRole("admin")` | server.js (inline/local) | server.js admin routes |
| `upload` (multer) | server.js | Gen 1/2/3 document uploads |
| `createNotification` | server.js | approval/rejection notifications |
| `createVerificationNotification` | server.js (inline) | Gen 1 verification_notifications |
| `pool` shim | `./db.js` | server.js, trust-reputation-service |
| `db` (better-sqlite3) | `./db.js` | engine, verification-trust-service, scripts |

**Extraction blocker:** `upload` (multer) middleware and `createNotification`/`createVerificationNotification` helpers are defined inline in server.js and must be extracted to shared helpers before the domain can be modularized.

---

## 8. CROSS-DOMAIN DEPENDENCIES

| Dependency | Direction | Detail |
|-----------|-----------|--------|
| `users` table | Trust → Users | verification_level, email_verified, trust_score, trust_tier, risk_score, is_flagged, account_type |
| `advertisers` table | Trust → Ads | verified, verification_level, verification_date, verified_brand, reputation_score |
| `brands` table | Trust → Brands | verified column |
| `ads` table | Trust → Ads | ads quality metrics for trust score computation |
| `audit_logs` table | Trust → Audit | activity tracking in computeTrustScore |
| `notifications` | Trust → Communications | createNotification on approve/reject |
| `brand_followers`, `brands` | Trust → Brands | ranking followers count |
| `subscription` | Trust → Subscription | active_subscription, premium_verified, calculateVerificationTrustScore |
| `payment/invoices` | Verification → Payment | verification levels gate premium features |
| `uploads/verification/` | Trust → Storage/FS | file system for document uploads |
| `search` | Trust → Search | getSearchBoost, verified/badges boost search ranking |

---

## 9. EXTRACTION BLOCKERS

1. **Table name conflicts** — `verification_requests`, `verification_documents`, `trust_scores`, `user_badges` are created/manipulated by multiple systems with different schemas. Cannot extract until a single canonical schema is chosen.
2. **Destructive migration** — `apply-enterprise-verification-trust.js` DROPs `verification_badges, user_badges, trust_scores, verification_requests, verification_documents` then recreates them, **destroying data** from Gen 1/5. Must be made idempotent/non-destructive.
3. **Broken service API** — `verification-trust-service.js` has signature mismatches with its server.js callers (dead/broken code paths).
4. **Inline helpers** — `upload` (multer), `createNotification`, `createVerificationNotification`, `requireRole` are inline in server.js.
5. **Dual DB access** — `db` vs `pool` shim must be unified.
6. **Duplicate verification levels** — basic/business/premium (Gen 1/4) vs L0–L7 (Gen 5) vs verification_types (Gen 2) — inconsistent semantics.
7. **Route shadowing** — `/api/verification/request`, `/api/verification/status`, `/api/admin/verification`, `/api/verification/documents` are each defined multiple times in server.js (later definitions shadow earlier ones).
8. **Reviews across entities** — `reviews` table used for advertisers, brands, AND products (product/brand routes exist), creating a many-to-many entity polymorphism that complicates extraction.

---

## 10. DUPLICATE LOGIC

- **`calculateTrustScore`** implemented in: `verification-trust-service.js` (client-side), `trust-reputation-service.js` (async, pool), `trust-reputation-engine.js` (computeTrustScore), `calculate-advertiser-reputation.js` (script), `calculateVerificationTrustScore` (verification-trust-service). **5 implementations.**
- **`getAdvertiserBadge`** in: `trust-reputation-service.js`, `src/verification-badges.js`, `src/premium-badge.js`, engine badge evaluator. **4 implementations.**
- **Verification approve/reject** logic duplicated across Gen 1/2/3/4/5 routes.
- **Document upload** logic duplicated across Gen 1/2/3 routes (multer inline in each).
- **`trust_scores`** table schema defined 3 times with different columns.

---

## 11. DEAD CODE

| Item | Reason |
|------|--------|
| `verification-trust-service.js` `submitVerificationRequest(userId, type, documentUrl)` | Caller passes `(userId, type, entity_id)` — wrong arg |
| `verification-trust-service.js` `getTrustScore(userId)` | Caller passes `(type, id)` — wrong signature |
| server.js calls to `approveVerificationRequest`, `rejectVerificationRequest`, `calculateTrustScore(type, id)` | These methods don't exist on the service |
| `calculate-advertiser-reputation.js`, `update-advertiser-reputation.js`, `verify-reputation-system.js` | Standalone scripts, never invoked by server |
| `migrations/create_advertiser_verification.sql` (singular) | Creates `advertiser_verification` (singular) — likely unused vs `advertiser_verifications` |
| `migrations/create_advertiser_trust_scores.sql`, `create_advertiser_badges.sql`, `create_advertiser_reviews.sql` | Parallel advertiser tables with no obvious route usage |

---

## 12. CLASSIFICATION

| Component | Classification | Rationale |
|-----------|---------------|-----------|
| `trust-reputation-engine.js` (router + schema) | **READY** | Self-contained router, own schema, has test. But conflicts with Gen 4 tables. |
| `trust-reputation-service.js` (advertiser trust) | **PARTIALLY READY** | Clean service, used by server.js; depends on `reviews`, `trust_scores`, `reputation_badges`, `fraud_flags` tables. |
| Gen 3 `advertiser_verifications` routes | **PARTIALLY READY** | Cleaner schema but interwoven in server.js with inline upload/notify. |
| Gen 2 `verification_requests_v2` routes | **PARTIALLY READY** | Clean tables but inline in server.js, needs multer + notice extraction. |
| Gen 1 legacy verification routes | **BLOCKED** | Massive duplication, 3 near-identical submit endpoints, inline everything. |
| Gen 4 `verification-trust-service.js` | **BLOCKED** | Broken API, destructive migration dependency. |
| Advertiser reputation scripts | **READY (for deletion)** | Dead standalone scripts. |
| `src/verification-badges.js` | **READY** | Frontend display component, no server dependency. |
| `src/premium-badge.js` | **READY** | Frontend badge component. |
| Reviews/moderation routes | **PARTIALLY READY** | Clean but entity-polymorphic (advertiser/brand/product). |

---

## 13. ESTIMATED REMOVABLE LINES

| File / Area | Est. Lines |
|-------------|-----------|
| `verification-trust-service.js` (whole file, broken) | ~188 |
| `calculate-advertiser-reputation.js` (dead script) | ~131 |
| `update-advertiser-reputation.js` (dead script) | ~108 |
| `verify-reputation-system.js` (dead script) | ~80 |
| `apply-advertiser-reputation.js` (dead script) | ~70 |
| `apply-enterprise-verification-trust.js` (destructive, fold into migration) | ~77 |
| Gen 1 legacy verification routes (server.js) | ~600 |
| Gen 1 `verification-request`/`verification-request` legacy duplicates | ~150 |
| Duplicated `verification/request|status|documents|admin/verification` shadowed routes | ~200 |
| Dead `advertiser_*` migration apply scripts | ~100 |
| **Estimated total removable** | **≈ 1,700 lines** |

---

## 14. RECOMMENDED EXTRACTION ORDER

> **Precondition:** Resolve DB/table conflicts and fix the broken service API first.

1. **Extract shared helpers** — `upload` (multer), `createNotification`, `createVerificationNotification`, `requireRole` into `src/utils/` (cross-cutting prerequisite).
2. **Extract `trust-reputation-service.js`** (advertiser trust) → `src/modules/trust/` — cleanest, self-contained, low risk.
3. **Extract `trust-reputation-engine.js`** → `src/modules/trust/` — standalone router, has test; reconcile table names with chosen canonical schema.
4. **Extract reviews/moderation routes** → `src/modules/reviews/` — resolve entity polymorphism (advertiser/brand/product) via polymorphic `entity_type`+`entity_id` or per-entity tables.
5. **Extract Gen 3 `advertiser-verifications` routes** → `src/modules/verification/` — canonical advertiser verification.
6. **Extract Gen 2 `verification_requests_v2` routes** → `src/modules/verification/` — user verification.
7. **Delete Gen 1 legacy verification routes** (fold into canonical verification module).
8. **Delete Gen 4 `verification-trust-service.js`** and reconcile `apply-enterprise-verification-trust.js` into a non-destructive migration.
9. **Extract `src/verification-badges.js`** → `src/modules/verification/` frontend component.
10. **Delete dead advertiser reputation/trust scripts** and unused `advertiser_*` migrations.

---

## 15. RISK ASSESSMENT

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Table schema conflicts (verification_requests, trust_scores, user_badges) | **CRITICAL** | Choose canonical schema; write migration to reconcile; verify all consumers |
| Destructive migration (apply-enterprise-verification-trust) | **CRITICAL** | Make idempotent; never DROP tables with live data |
| Broken service API (verification-trust-service) | **HIGH** | Fix signatures or remove dead routes |
| Route shadowing in server.js | **HIGH** | De-duplicate routes; earlier definitions currently unreachable |
| Dual DB access (db vs pool) | **MEDIUM** | Standardize on one pattern |
| Reviews entity polymorphism | **MEDIUM** | Introduce entity_type/entity_id |
| Upload/inline helpers | **MEDIUM** | Extract to shared utils first |
| Data loss from DROP TABLE in migration | **CRITICAL** | Back up DB before any migration |

---

## 16. FINAL READINESS VERDICT

**🔴 BLOCKED**

The Verification & Trust domain CANNOT be cleanly extracted in its current state. The presence of **5 verification systems**, **4 trust/badge systems**, **conflicting table schemas**, **a destructive migration**, **broken service APIs**, and **shadowed routes** makes extraction high-risk without an upfront consolidation phase.

**Required before extraction:**
1. Consolidate verification to ONE canonical system (recommend Gen 3 `advertiser_verifications` + Gen 5 engine, or a single new schema).
2. Consolidate trust scores to ONE implementation.
3. Reconcile `verification_requests`, `verification_documents`, `trust_scores`, `user_badges` table schemas.
4. Fix or delete `verification-trust-service.js`.
5. Make `apply-enterprise-verification-trust.js` non-destructive.
6. Extract shared helpers (multer `upload`, notifications, `requireRole`).

**Once the above consolidation is complete**, the domain is estimated to yield **~1,700 removable lines** and extract cleanly into `src/modules/verification/` and `src/modules/trust/` (or a combined `src/modules/verification-trust/`).

---

*End of Phase 8.22 Audit — no code, database, or route changes were made.*