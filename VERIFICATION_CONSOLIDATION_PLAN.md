# PHASE 8.22A — Verification & Trust Consolidation Plan

**Status:** AUDIT ONLY — No code, database, or route changes made.
**Date:** 2026-08-10
**Prerequisite:** Phase 8.22 `VERIFICATION_TRUST_AUDIT.md` (maps the fragmented domain).

---

## 1. EXECUTIVE SUMMARY

The Phase 8.22 audit identified **5 parallel verification systems**, **4 trust/badge systems**, and **conflicting table schemas**. This consolidation plan determines the **single canonical architecture** by analyzing the **live database schema and data**.

**Key discovery from live DB inspection:** The Verification & Trust domain is essentially **data-empty** in production. Only **seeded config tables** contain meaningful rows (`verification_types`=6, `badges`=7, `verification_badges`=3, `account_types`=4), plus a few **1-row placeholders** (`verification_requests`, `advertiser_reputation`, `reputation_badges`). All transactional tables (verification_requests_v2, verification_documents, verification_logs, reviews, trust_scores data, user_badges, fraud_*, etc.) are **empty**.

This means consolidation can be **aggressive and low-risk** — the canonical system is selected on **architectural merit**, not data-preservation constraints.

**CONSOLIDATION VERDICT: The `trust-reputation-engine.js` (Gen 5) is the canonical Verification & Trust owner.** It is the only system with: 8-level verification, event-driven design, immutable verification/trust history, fraud engine, dynamic badges, reputation snapshots, soft-delete policy, and a passing test suite.

---

## 2. CANONICAL VERIFICATION OWNER

**OWNER: `trust-reputation-engine.js` (Gen 5)**

| Criterion | Gen 5 (engine) | Why it wins |
|-----------|----------------|-------------|
| Verification levels | L0–L7 (email→enterprise) | Most complete, maps to modern identity tiers |
| Immutable history | `verification_history` | Audit-grade, other gens lack this |
| Event-driven | EventEmitter + `trust_audit_logs` | Extensible, observable |
| Document integrity | `document_hash` + duplicate detection | Anti-fraud, other gens lack this |
| Soft-delete | `deleted_at` policy | Safer data lifecycle |
| Test suite | `test/trust-reputation-engine.test.js` | Only system with tests |
| Schema maturity | `ensureSchema()` idempotent | Self-healing, safe to run |
| Live data | `verification_requests` (1 row) hybrid | No real data to lose |

**Canonical verification tables (Gen 5):**
- `verification_requests` (level-based, with `deleted_at`, `rejection_reason`)
- `verification_history` (immutable level changes)
- `verification_documents` (with `file_path`, `document_hash`, `expires_at`)
- `account_types` (L0–L7 account tiers)

**Recommendation:** Gen 5 verification replaces Gen 1/2/3/4 verification entirely.

---

## 3. CANONICAL TRUST OWNER

**OWNER: `trust-reputation-engine.js` (Gen 5) — trust score & tiers**

The engine's `computeTrustScore()` (weighted 0–100, 6 components) and `tierFromScore()` (Bronze→Diamond) is the canonical trust system, persisted on the `users` table (`trust_score`, `trust_tier`, `trust_score_last_calculated`, `risk_score`) with immutable `trust_score_history`.

**Separate concern — Advertiser Reviews & Moderation: `trust-reputation-service.js`**
- The `reviews` / `review_reports` / `fraud_flags` / `reputation_badges` (advertiser) subsystem is a **distinct concern** (advertiser reviews/reputation) and should be retained BUT **de-coupled** from trust-score computation.
- Its `calculateTrustScore(advertiserId)` writes to `trust_scores` — which **currently has the Gen 4 schema** (`user_id, score, verified, followers...`), NOT the service's expected schema (`advertiser_id, trust_score, average_rating...`). **This is a live schema mismatch** — the service's `calculateTrustScore` would fail at runtime if invoked.

**Canonical trust tables:**
- `users.trust_score`, `users.trust_tier`, `users.risk_score` (denormalized canonical values)
- `trust_score_history` (immutable)
- `reputation_snapshots` (daily snapshots)
- `trust_reviews` (user→user trust reviews, distinct from advertiser reviews)

**Recommendation:** Trust score computation is owned by the engine. Advertiser review moderation (`reviews`, `review_reports`, `fraud_flags`) is owned by a separate reviews module that **does not** write to `trust_scores`.

---

## 4. CANONICAL BADGE OWNER

**OWNER: `trust-reputation-engine.js` (Gen 5)**

| Badge System | Tables | Status |
|--------------|--------|--------|
| **Gen 5 engine** | `badges` (7 seeded) + `user_badges` | **CANONICAL** — dynamic requirements_json, event-driven awarding |
| Gen 4 enterprise | `verification_badges` (3 seeded) + `user_badges` | **DEPRECATE** — static badges, duplicates engine |
| trust-reputation-service | `reputation_badges` (1 row) | **DEPRECATE** — advertiser-specific, dead data |
| advertiser_badges | `advertiser_badges` | **DEPRECATE** — never populated, no canonical use |
| Frontend display | `src/verification-badges.js` | **RETAIN as presentation layer** — refactor to read from engine badges |
| Premium badge | `src/premium-badge.js` | **RETAIN** — subscription concern, not verification |

**Canonical badge tables:** `badges` + `user_badges` (Gen 5 schema: `user_id`, `badge_id`, UNIQUE(user_id, badge_id)).

**Note:** The live `user_badges` table currently has the **Gen 4 schema** (`entity_type`, `entity_id`, `is_active`). This must be reconciled to the Gen 5 schema during consolidation.

---

## 5. DEAD SYSTEMS

| System | Evidence | Action |
|--------|----------|--------|
| **Gen 4 `verification-trust-service.js`** | Broken API (signature mismatches with server.js callers); static badges; `getTrustScore(userId)` vs caller `(type, id)` | **DELETE** — fold canonical logic into engine |
| **Gen 4 `apply-enterprise-verification-trust.js`** | Destructively DROPs tables; creates conflicting schema | **DELETE** — replace with non-destructive engine `ensureSchema()` |
| **Legacy advertiser reputation scripts** | `calculate-advertiser-reputation.js`, `update-advertiser-reputation.js`, `verify-reputation-system.js`, `apply-advertiser-reputation.js` — never invoked by server | **DELETE** |
| **`advertiser_reputation` table** | 1 placeholder row, only written by dead scripts | **DEPRECATE** |
| **`reputation_badges` table** | 1 row, only written by trust-reputation-service (which is de-coupled) | **DEPRECATE** |
| **`advertiser_trust_scores`, `advertiser_badges`, `advertiser_reviews`** | Empty, no route usage | **DEPRECATE** (migrations exist but tables never utilized) |
| **`advertiser_verification` (singular)** | Empty, unused vs `advertiser_verifications` | **DEPRECATE** |

---

## 6. BROKEN SYSTEMS

| System | Breakage | Severity |
|--------|----------|----------|
| **`trust-reputation-service.js` `calculateTrustScore`** | Writes to `trust_scores` expecting `advertiser_id, trust_score, average_rating...` but live table has Gen 4 schema `user_id, score, verified, followers...` → **runtime failure** | **HIGH** |
| **`verification-trust-service.js`** | Entire API mismatches server.js callers (`approveVerificationRequest`, `rejectVerificationRequest`, `calculateTrustScore(type,id)` don't exist) | **HIGH** |
| **Gen 5 `verification_documents` insert** | Engine inserts `file_path`, `document_hash`, `expires_at` but live table (Gen 4 schema) lacks these columns → **runtime failure on document upload** | **HIGH** |
| **`pool` shim (db.js)** | `RETURNING` returns `rows` only; repeated `$1` placeholders not expanded reliably | **MEDIUM** |

---

## 7. DESTRUCTIVE MIGRATIONS

| Migration | Destruction | Action |
|-----------|-------------|--------|
| **`apply-enterprise-verification-trust.js`** | DROPs `verification_badges, user_badges, trust_scores, verification_requests, verification_documents` then recreates with different schema | **REPLACE** with idempotent `ensureSchema()` reconciliation |
| **Any future migration touching conflicting tables** | Must not DROP | **Follow non-destructive policy** |

---

## 8. ARCHIVE CANDIDATES

These can be archived **immediately** (no live data, no active route dependency):

| Artifact | Reason |
|----------|--------|
| `verification-trust-service.js` | Broken, superseded by engine |
| `apply-enterprise-verification-trust.js` + `migrations/create_enterprise_verification_trust.sql` | Destructive, superseded |
| `calculate-advertiser-reputation.js`, `update-advertiser-reputation.js`, `verify-reputation-system.js`, `apply-advertiser-reputation.js` | Dead scripts |
| `migrations/create_advertiser_reputation.sql`, `create_advertiser_trust_scores.sql`, `create_advertiser_badges.sql`, `create_advertiser_reviews.sql`, `create_advertiser_verification.sql` | Unused parallel tables |
| Gen 1 legacy verification routes in server.js | Duplicated by Gen 2/3/5 |
| `migrations/create_verification_system.sql`, `update_verification_system_v2.sql` (Gen 1 advertiser verification) | Legacy, empty |

---

## 9. TABLES TO KEEP

| Table | Owner | Purpose |
|-------|-------|---------|
| `account_types` | Gen 5 | Verif levels L0–L7 (4 seeded) |
| `verification_requests` | Gen 5 | Canonical requests (reconcile to engine schema) |
| `verification_history` | Gen 5 | Immutable level history |
| `verification_documents` | Gen 5 | Canonical docs (add engine columns) |
| `badges` | Gen 5 | Canonical badges (7 seeded) |
| `user_badges` | Gen 5 | Canonical user badges (reconcile schema) |
| `trust_score_history` | Gen 5 | Immutable trust history |
| `reputation_snapshots` | Gen 5 | Daily trust snapshots |
| `trust_reviews` | Gen 5 | User trust reviews |
| `trust_audit_logs` | Gen 5 | Event/audit log |
| `fraud_events` | Gen 5 | Fraud registry |
| `users` (verification/trust columns) | Gen 5 | Denormalized trust/verif state |
| `advertisers` (verified, verification_level, verified_brand, verification_date) | Gen 1/4 | Advertiser verification state |
| `reviews` | Reviews module | Advertiser/product/brand reviews (after de-coupling) |
| `review_reports` | Reviews module | Review moderation |
| `fraud_flags` | Reviews module | Review fraud flags |
| `verification_types` | Gen 2 | Verification type catalog (6 seeded) — migrate into `account_types`/engine |

---

## 10. TABLES TO DEPRECATE

| Table | Reason |
|-------|--------|
| `verification_requests_v2` | Empty, Gen 2 superseded |
| `verification_logs` | Empty, superseded by engine `verification_history` + `trust_audit_logs` |
| `verification_notifications` | Empty, Gen 1 superseded |
| `verification_badges` | Static, superseded by engine `badges` |
| `reputation_badges` | Dead (1 row), advertiser-specific |
| `trust_scores` | **Schema conflict** — reconcile to engine `users.trust_score` or remove; 3 incompatible definitions |
| `advertiser_reputation` | Dead (1 row), legacy scripts only |
| `advertiser_trust_scores` | Empty, unused |
| `advertiser_badges` | Empty, unused |
| `advertiser_reviews` | Empty, unused |
| `advertiser_verification` | Empty, unused (singular) |
| `ratings_summary` | Empty, unused (superseded by reviews aggregation) |
| `user_reports`, `blocked_users` | Empty, belong to social/moderation domain (not verification) |

---

## 11. ROUTE OWNERSHIP MATRIX

| Route Group | Current Owner | Canonical Owner After Consolidation |
|-------------|---------------|--------------------------------------|
| `/api/trust/*` (19 routes) | Gen 5 engine | **Gen 5 engine** (unchanged) |
| `/api/admin/trust/*` (7 routes) | Gen 5 engine | **Gen 5 engine** (unchanged) |
| `/api/verification/*` (Gen 4 broken) | Gen 4 service | **DELETE** → engine `/api/trust/verification/*` |
| `/api/admin/verification/*` (Gen 4 broken) | Gen 4 service | **DELETE** → engine `/api/admin/trust/*` |
| `/api/verification/*` (Gen 2 v2 system) | server.js inline | **MIGRATE** → engine `/api/trust/verification/*` |
| `/api/verification/*` (Gen 1 advertiser) | server.js inline | **DELETE** (redundant) |
| `/api/advertiser-verifications/*` (Gen 3) | server.js inline | **MIGRATE** → engine advertiser verification |
| `/api/verification/submit`, `/api/verification-request` (Gen 1 legacy) | server.js inline | **DELETE** |
| `/api/verification/notifications/*` (Gen 1) | server.js inline | **DELETE** → engine audit |
| `/api/verification/stats` (Gen 1) | server.js inline | **MIGRATE** → engine admin stats |
| `/api/my-badges`, `/api/search-boost/:id` (Gen 4) | Gen 4 service | **MIGRATE** → engine `/api/trust/badges/:id` |
| `/api/reviews*` (advertiser/product/brand) | server.js inline + trust-reputation-service | **RETAIN** in reviews module |
| `/api/trust-score/:id`, `/api/advertiser-rankings`, `/api/advertisers/:id/reputation` | trust-reputation-service | **RETAIN** (advertiser reputation) |
| `/api/admin/reviews*` | server.js inline | **RETAIN** in reviews module |

---

## 12. SAFE CONSOLIDATION ROADMAP

> **Migration-free strategy** — no data migration required because transactional tables are empty. Consolidation is achieved by **code redirection + schema reconciliation**, not data movement.

### Phase A — Schema Reconciliation (non-destructive)
1. Replace `apply-enterprise-verification-trust.js` with an idempotent `ensureSchema()` that reconciles `verification_requests`, `verification_documents`, `user_badges` to the **Gen 5 schema** (add missing columns, never DROP).
2. Reconcile `trust_scores` — either remove it in favor of `users.trust_score` (engine) or align to one schema. **Recommend:** remove `trust_scores` table; trust score lives on `users` + `trust_score_history`.
3. Fix `verification_documents` to include `file_path`, `document_hash`, `expires_at` (engine insert columns).

### Phase B — De-couple Advertiser Reviews
4. Remove `trust-reputation-service.js` dependency on `trust_scores`. Route `reviews`/`review_reports`/`fraud_flags` through a dedicated reviews module.
5. Retire `calculateTrustScore(advertiserId)` in trust-reputation-service; route trust persistence through the engine.

### Phase C — Delete Broken/Dead Systems
6. Delete `verification-trust-service.js` and its server.js routes.
7. Delete `apply-enterprise-verification-trust.js` + `migrations/create_enterprise_verification_trust.sql`.
8. Delete dead advertiser reputation scripts + unused `advertiser_*` migrations.
9. Delete Gen 1 legacy verification routes (server.js).

### Phase D — Route Migration
10. Point Gen 2/3 verification routes at the engine's canonical `/api/trust/verification/*` endpoints.
11. Migrate `/api/my-badges`, `/api/search-boost/:id` to engine badge endpoints.
12. Migrate `/api/verification/stats` to engine admin stats.

### Phase E — Canonical Module Extraction
13. Extract `trust-reputation-engine.js` → `src/modules/verification-trust/` (routes + schema + service).
14. Extract reviews/moderation → `src/modules/reviews/`.
15. Extract `src/verification-badges.js` → `src/modules/verification-trust/` presentation layer.

---

## 13. EXTRACTION READINESS AFTER CONSOLIDATION

After completing the Safe Consolidation Roadmap:

| Aspect | Readiness |
|--------|-----------|
| **Canonical verification** | **READY** — single engine owner, 8 levels, immutable history |
| **Canonical trust** | **READY** — single engine owner, `users.trust_score` + history |
| **Canonical badges** | **READY** — single engine owner, `badges` + `user_badges` |
| **Advertiser reviews/moderation** | **READY** — de-coupled reviews module |
| **Schema conflicts** | **RESOLVED** — reconciled to Gen 5 schema |
| **Destructive migrations** | **ELIMINATED** — non-destructive ensureSchema |
| **Broken services** | **REMOVED** — verification-trust-service deleted |
| **Dead code** | **REMOVED** — legacy scripts + parallel tables archived |
| **Route shadowing** | **RESOLVED** — single canonical route set |
| **Extraction blocker: DB access** | **RESOLVED** — standardize engine on `db` (better-sqlite3) |

**Estimated removable lines after consolidation:** ~1,700 (as per Phase 8.22 audit) — Gen 4 service, dead scripts, Gen 1 legacy routes, parallel migrations, and duplicate `trust_scores`/badge logic.

**FINAL EXTRACTION READINESS: ✅ READY** (after consolidation) — the Verification & Trust domain will extract cleanly into:
- `src/modules/verification-trust/` (engine: routes, schema, service, badges)
- `src/modules/reviews/` (advertiser/product/brand review moderation)

---

*End of Phase 8.22A Consolidation Plan — audit only. No code, database, or route changes were made.*