# PHASE 8.24 — Schema Reconciliation Impact Audit

**Status:** AUDIT ONLY — No code, database, migration, or table changes made.
**Date:** 2026-08-10
**Scope:** Determine exact impact of reconciling `verification_requests`, `verification_documents`, `user_badges`, `trust_scores`.

---

## 1. CURRENT LIVE SCHEMA (queried from adsmarket.db)

### 1.1 `verification_requests` — 1 row
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | INTEGER | - | PK |
| user_id | INTEGER | - | Gen 4/5 |
| verification_type | VARCHAR(50) | - | Gen 4/5 |
| document_url | TEXT | - | Gen 4 |
| status | VARCHAR(30) | 'pending' | all |
| admin_notes | TEXT | - | Gen 1/4 |
| created_at | DATETIME | CURRENT_TIMESTAMP | all |
| reviewed_by | INTEGER | - | Gen 5 |
| level | INTEGER | 0 | Gen 5 |
| deleted_at | DATETIME | - | Gen 5 |
| reviewed_at | DATETIME | - | Gen 5 |
| rejection_reason | TEXT | - | Gen 1/5 |

**Indexes:** idx_vreq_status(status), idx_vreq_user(user_id), idx_verification_requests_status(status), idx_verification_requests_user(user_id)

### 1.2 `verification_documents` — 0 rows
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | INTEGER | - | PK |
| request_id | INTEGER | - | Gen 5 |
| user_id | INTEGER | - | Gen 2 |
| document_type | VARCHAR(50) | - | Gen 2/5 |
| document_url | TEXT | - | Gen 2 |
| status | VARCHAR(20) | 'pending' | Gen 2/5 |
| created_at | DATETIME | CURRENT_TIMESTAMP | all |

**Indexes:** idx_vdoc_request(request_id), idx_verification_documents_user(user_id), idx_verification_documents_request(request_id)

### 1.3 `user_badges` — 0 rows (functional Gen 4+5 hybrid)
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | INTEGER | - | PK |
| user_id | INTEGER | - | Gen 4/5 |
| badge_id | INTEGER | - | Gen 5 |
| entity_type | VARCHAR(30) | - | Gen 4 |
| entity_id | INTEGER | - | Gen 4 |
| awarded_at | DATETIME | CURRENT_TIMESTAMP | Gen 4/5 |
| is_active | BOOLEAN | true | Gen 4 |

**Indexes:** idx_user_badges_entity(entity_type,entity_id), idx_user_badges_user(user_id), **sqlite_autoindex_user_badges_1 UNIQUE(user_id,badge_id,entity_type,entity_id)**

### 1.4 `trust_scores` — 0 rows (THIRD distinct schema)
| Column | Type | Default | Notes |
|--------|------|---------|-------|
| id | INTEGER | - | PK |
| user_id | INTEGER | - | user-based |
| score | INTEGER | 0 | user-based |
| verified | INTEGER | 0 | user-based |
| followers | INTEGER | 0 | user-based |
| active_ads | INTEGER | 0 | user-based |
| reports_count | INTEGER | 0 | user-based |
| updated_at | DATETIME | CURRENT_TIMESTAMP | user-based |

**Indexes:** idx_trust_scores_score(score), idx_trust_scores_user(user_id)

---

## 2. EXPECTED SCHEMA BY EACH SERVICE

### 2.1 `verification_requests` — expected columns
| Consumer | Expected Columns | Missing in Live | Result |
|----------|-----------------|-----------------|--------|
| Gen 5 engine (canonical) | user_id, verification_type, level, status, submitted_at, reviewed_at, reviewed_by, rejection_reason, deleted_at, created_at | submitted_at | **WORKS** (submitted_at optional) |
| Gen 1 routes (retained) | advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, company_certificate, document_url, documents, verification_level, status, admin_notes, reviewed_at, rejection_reason | **advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, company_certificate, documents, verification_level** | **FAILS** (9 columns missing) |
| Gen 4 (archived) | user_id, verification_type, document_url, status, admin_notes | - | **WORKS** (all present) |

### 2.2 `verification_documents` — expected columns
| Consumer | Expected Columns | Missing in Live | Result |
|----------|-----------------|-----------------|--------|
| Gen 5 engine | request_id, document_type, file_path, document_hash, status, expires_at, created_at, deleted_at | **file_path, document_hash, expires_at, deleted_at** | **FAILS** (4 columns missing) |
| Gen 2 routes (extracted) | verification_request_id, user_id, document_type, document_url, status, created_at | **verification_request_id** | **FAILS** (1 column missing) |

### 2.3 `user_badges` — expected columns
| Consumer | Expected Columns | Missing in Live | Result |
|----------|-----------------|-----------------|--------|
| Gen 5 engine | user_id, badge_id, awarded_at | - | **WORKS** (all present) |
| Gen 4 (archived) | user_id, entity_type, entity_id, is_active | - | **WORKS** (all present) |

**user_badges is a functional hybrid — both Gen 4 and Gen 5 schemas are satisfied.**

### 2.4 `trust_scores` — expected columns
| Consumer | Expected Columns | Missing in Live | Result |
|----------|-----------------|-----------------|--------|
| trust-reputation-service | advertiser_id, trust_score, average_rating, review_count, verification_bonus, account_age_bonus, ads_quality_score, fraud_penalty, calculated_at | **ALL 9 missing** | **FAILS** (0 present) |
| Gen 5 engine | (uses users.trust_score, not this table) | N/A | **NOT USED** |

---

## 3. COLUMNS ACTUALLY USED AT RUNTIME

### 3.1 `verification_requests` — used columns
- Engine (canonical): id, user_id, verification_type, level, status, reviewed_by, reviewed_at, rejection_reason, deleted_at, created_at → **10 used**
- Gen 1 routes (retained): id, advertiser_id (FAILS), company_name (FAILS), status, admin_notes, verification_level (FAILS) → **would need 9 missing columns**

### 3.2 `verification_documents` — used columns
- Engine: id, request_id, document_type, document_url (used as file_path fallback? No — engine uses file_path) → **requests file_path**
- Gen 2 routes: id, verification_request_id (FAILS), user_id, document_type, document_url, status → **requests verification_request_id**

### 3.3 `user_badges` — used columns
- Engine: user_id, badge_id, awarded_at → **all used**
- Gen 4: user_id, entity_type, entity_id, is_active → **all used**

### 3.4 `trust_scores` — used columns
- trust-reputation-service: **none of the live columns match** — user_id exists but service uses advertiser_id

---

## 4. UNUSED COLUMNS

### 4.1 `verification_requests`
| Column | Used By | Status |
|--------|---------|--------|
| document_url | Gen 4 (archived) | **UNUSED** (Gen 4 archived) |
| admin_notes | Gen 1 + Gen 4 | Gen 1 retained — used |
| rejection_reason | Gen 1 + Gen 5 | used |

### 4.2 `verification_documents`
- All columns used by Gen 2 or Gen 5 (both active) — **no unused columns** (but both fail due to missing columns)

### 4.3 `user_badges`
| Column | Used By | Status |
|--------|---------|--------|
| entity_type | Gen 4 (archived) | **UNUSED** (Gen 4 archived) |
| entity_id | Gen 4 (archived) | **UNUSED** (Gen 4 archived) |
| is_active | Gen 4 (archived) | **UNUSED** (Gen 4 archived) |

### 4.4 `trust_scores`
| Column | Used By | Status |
|--------|---------|--------|
| user_id | trust-reputation-service (uses advertiser_id) | **UNUSED** (mismatch) |
| score | no active consumer | **UNUSED** |
| verified | no active consumer | **UNUSED** |
| followers | no active consumer | **UNUSED** |
| active_ads | no active consumer | **UNUSED** |
| reports_count | no active consumer | **UNUSED** |

**trust_scores is effectively an orphaned table with no active consumer.**

---

## 5. SAFE ADDITIVE COLUMNS (non-destructive)

| Table | Additive Column | Type | Needed By |
|-------|----------------|------|-----------|
| verification_requests | advertiser_id | INTEGER | Gen 1 routes |
| verification_requests | company_name | VARCHAR(255) | Gen 1 routes |
| verification_requests | commercial_register | TEXT | Gen 1 routes |
| verification_requests | tax_number | VARCHAR(50) | Gen 1 routes |
| verification_requests | national_id | VARCHAR(50) | Gen 1 routes |
| verification_requests | passport_number | VARCHAR(50) | Gen 1 routes |
| verification_requests | company_certificate | TEXT | Gen 1 routes |
| verification_requests | documents | TEXT | Gen 1 routes |
| verification_requests | verification_level | VARCHAR(20) | Gen 1 routes |
| verification_requests | submitted_at | DATETIME | Gen 5 engine |
| verification_documents | verification_request_id | INTEGER | Gen 2 routes |
| verification_documents | file_path | TEXT | Gen 5 engine |
| verification_documents | document_hash | TEXT | Gen 5 engine |
| verification_documents | expires_at | DATETIME | Gen 5 engine |
| verification_documents | deleted_at | DATETIME | Gen 5 engine |
| trust_scores | advertiser_id | INTEGER | trust-reputation-service |
| trust_scores | trust_score | INTEGER | trust-reputation-service |
| trust_scores | average_rating | REAL | trust-reputation-service |
| trust_scores | review_count | INTEGER | trust-reputation-service |
| trust_scores | verification_bonus | INTEGER | trust-reputation-service |
| trust_scores | account_age_bonus | INTEGER | trust-reputation-service |
| trust_scores | ads_quality_score | INTEGER | trust-reputation-service |
| trust_scores | fraud_penalty | INTEGER | trust-reputation-service |
| trust_scores | calculated_at | DATETIME | trust-reputation-service |

**All additive columns are safe — none require data transformation or loss.**

---

## 6. DESTRUCTIVE CHANGES (avoid)

| Change | Risk | Avoid |
|--------|------|-------|
| DROP `user_badges.entity_type`, `entity_id`, `is_active` | Gen 4 columns — but Gen 4 archived; safe to drop AFTER confirming no Gen 4 consumer | Defer |
| DROP `verification_requests.document_url` | Gen 4 column — Gen 4 archived; but Gen 2 verification_documents uses document_url (different table) | Defer |
| DROP `trust_scores` `user_id`, `score`, `verified`, etc. | No active consumer uses them, but destructive | Defer |
| Recreate tables (DROP + CREATE) | **Data loss** — even 1 row in verification_requests is data | **NEVER** |

---

## 7. DATA-LOSS RISKS

| Table | Row Count | Data-Loss Risk |
|-------|-----------|----------------|
| verification_requests | **1** | **MINIMAL** — 1 row; additive migration preserves it |
| verification_documents | **0** | **NONE** — empty table |
| user_badges | **0** | **NONE** — empty table |
| trust_scores | **0** | **NONE** — empty table |

**Overall data-loss risk: MINIMAL.** The only populated table is `verification_requests` (1 row). An additive migration (ALTER TABLE ADD COLUMN) preserves all existing data. No destructive DROP is required.

---

## 8. ROUTE DEPENDENCIES

### 8.1 Routes reading/writing `verification_requests`
| Route | Column Dependency | Status |
|-------|-------------------|--------|
| `/api/verification/status` (Gen 2, extracted) | verification_requests_v2 (different table) | Independent |
| `/api/verification/status` (Gen 1, line 1064 shadowed) | advertisers, verification_requests.advertiser_id | **FAILS** (advertiser_id missing) |
| `/api/my-verification-status` (Gen 1) | advertisers, verification_requests.advertiser_id | **FAILS** |
| `/api/verification/submit` (Gen 1) | INSERT verification_requests(advertiser_id, company_name, ...) | **FAILS** |
| `/api/verification-request` (Gen 1) | INSERT verification_requests(advertiser_id, ...) | **FAILS** |
| `/api/verification/stats` (Gen 1) | verification_requests.verification_level | **FAILS** (verification_level missing) |
| `/api/admin/verifications` (Gen 1) | verification_requests.advertiser_id | **FAILS** |
| Engine `/api/trust/verification/*` (canonical) | verification_requests.user_id, level, status | **WORKS** |

### 8.2 Routes reading/writing `verification_documents`
| Route | Column Dependency | Status |
|-------|-------------------|--------|
| `/api/verification/upload` (Gen 2, extracted) | verification_documents.verification_request_id | **FAILS** |
| `/api/verification/status` (Gen 2, extracted) | verification_documents.user_id | **WORKS** |
| Engine `/api/trust/verification/documents` | verification_documents.request_id, file_path, document_hash | **FAILS** (file_path, document_hash missing) |

### 8.3 Routes reading/writing `user_badges`
| Route | Column Dependency | Status |
|-------|-------------------|--------|
| Engine `/api/trust/badges/:id` | user_badges.user_id, badge_id | **WORKS** |

### 8.4 Routes reading/writing `trust_scores`
| Route | Column Dependency | Status |
|-------|-------------------|--------|
| `/api/trust-score/:advertiserId` (extracted) | trust-reputation-service.getAdvertiserReputation → trust_scores.advertiser_id | **FAILS** (advertiser_id missing) |
| `/api/advertisers/:id/trust-score` (extracted) | trust_scores.advertiser_id | **FAILS** |
| `/api/advertisers/rankings` (extracted) | trust_scores.advertiser_id | **FAILS** |

---

## 9. SERVICE DEPENDENCIES

| Service | Table | Dependency | Status |
|---------|-------|------------|--------|
| trust-reputation-engine.js (canonical) | verification_requests | user_id, level, status | **WORKS** |
| trust-reputation-engine.js (canonical) | verification_documents | request_id, file_path, document_hash | **BLOCKED** (additive needed) |
| trust-reputation-engine.js (canonical) | user_badges | user_id, badge_id | **WORKS** |
| trust-reputation-service.js (extracted) | trust_scores | advertiser_id, trust_score, average_rating, ... | **BLOCKED** (9 additive needed) |
| verification-gen2-routes.js (extracted) | verification_requests_v2 | (separate table) | **WORKS** |
| verification-gen2-routes.js (extracted) | verification_documents | verification_request_id | **BLOCKED** (additive needed) |
| verification-gen3-routes.js (extracted) | advertiser_verifications | (separate table) | **WORKS** |

---

## 10. MIGRATION STRATEGY (recommended - additive only)

### Step 1: Backup
- `cp adsmarket.db adsmarket.db.bak` (before any migration)

### Step 2: Additive ALTER TABLE for `verification_requests`
```sql
ALTER TABLE verification_requests ADD COLUMN advertiser_id INTEGER;
ALTER TABLE verification_requests ADD COLUMN company_name VARCHAR(255);
ALTER TABLE verification_requests ADD COLUMN commercial_register TEXT;
ALTER TABLE verification_requests ADD COLUMN tax_number VARCHAR(50);
ALTER TABLE verification_requests ADD COLUMN national_id VARCHAR(50);
ALTER TABLE verification_requests ADD COLUMN passport_number VARCHAR(50);
ALTER TABLE verification_requests ADD COLUMN company_certificate TEXT;
ALTER TABLE verification_requests ADD COLUMN documents TEXT;
ALTER TABLE verification_requests ADD COLUMN verification_level VARCHAR(20);
ALTER TABLE verification_requests ADD COLUMN submitted_at DATETIME;
```

### Step 3: Additive ALTER TABLE for `verification_documents`
```sql
ALTER TABLE verification_documents ADD COLUMN verification_request_id INTEGER;
ALTER TABLE verification_documents ADD COLUMN file_path TEXT;
ALTER TABLE verification_documents ADD COLUMN document_hash TEXT;
ALTER TABLE verification_documents ADD COLUMN expires_at DATETIME;
ALTER TABLE verification_documents ADD COLUMN deleted_at DATETIME;
```

### Step 4: Additive ALTER TABLE for `trust_scores`
```sql
ALTER TABLE trust_scores ADD COLUMN advertiser_id INTEGER;
ALTER TABLE trust_scores ADD COLUMN trust_score INTEGER;
ALTER TABLE trust_scores ADD COLUMN average_rating REAL;
ALTER TABLE trust_scores ADD COLUMN review_count INTEGER;
ALTER TABLE trust_scores ADD COLUMN verification_bonus INTEGER;
ALTER TABLE trust_scores ADD COLUMN account_age_bonus INTEGER;
ALTER TABLE trust_scores ADD COLUMN ads_quality_score INTEGER;
ALTER TABLE trust_scores ADD COLUMN fraud_penalty INTEGER;
ALTER TABLE trust_scores ADD COLUMN calculated_at DATETIME;
```

### Step 5: NO changes to `user_badges` (functional hybrid already)

### Step 6: Indexes (additive)
```sql
CREATE INDEX IF NOT EXISTS idx_vreq_advertiser ON verification_requests(advertiser_id);
CREATE INDEX IF NOT EXISTS idx_vdoc_request_v2 ON verification_documents(verification_request_id);
CREATE INDEX IF NOT EXISTS idx_ts_advertiser ON trust_scores(advertiser_id);
```

### Step 7: Verify
- Run `node --check` on all modules
- Run the audit queries to confirm columns added

---

## 11. ROLLBACK PLAN

Since the migration is **purely additive** (ALTER TABLE ADD COLUMN), rollback is trivial and lossless:

1. **Restore backup:** `cp adsmarket.db.bak adsmarket.db`
2. **Or drop added columns** (SQLite doesn't support DROP COLUMN in older versions; must recreate table):
   - For SQLite 3.35+: `ALTER TABLE table DROP COLUMN column`
   - For older: recreate table without the added columns, copy data, drop old, rename

**Rollback risk: LOW** — additive columns carry no data, so dropping them or restoring backup is lossless.

---

## 12. RISK ASSESSMENT

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Data loss (verification_requests 1 row) | **LOW** | Additive ALTER preserves all data; backup first |
| Gen 1 routes currently failing (9 missing columns) | **MEDIUM** | Additive migration fixes; no code change needed |
| Gen 2 upload currently failing (verification_request_id missing) | **MEDIUM** | Additive migration fixes |
| Gen 5 document upload failing (file_path, document_hash missing) | **MEDIUM** | Additive migration fixes |
| trust-reputation-service failing (9 missing columns) | **MEDIUM** | Additive migration fixes |
| user_badges hybrid (functional) | **LOW** | No change needed; defer any column drop |
| third-party/unknown consumers of trust_scores user_id schema | **LOW** | Additive columns don't break existing user_id schema |
| SQLite ALTER TABLE limitations | **LOW** | All changes are ADD COLUMN (fully supported) |

---

## 13. GO/NO-GO VERDICT

### Classification: **GO — SAFE TO RECONCILE (additive only)**

**Rationale:**
1. **All required changes are ADDITIVE** (ALTER TABLE ADD COLUMN) — no destructive DROP/CREATE needed.
2. **Data-loss risk is MINIMAL** — only `verification_requests` has data (1 row), and additive migration preserves it.
3. **`user_badges` requires NO change** — it is already a functional Gen 4+5 hybrid.
4. **`trust_scores` is orphaned** (0 rows, no active consumer) — additive columns make it usable by trust-reputation-service without breaking anything.
5. **Rollback is lossless** — restore backup or drop added columns.

### Recommended Sequence:
1. **Backup** adsmarket.db
2. **Apply additive migration** (10 + 5 + 9 = 24 ALTER TABLE ADD COLUMN statements + 3 indexes)
3. **Verify** all routes now work (Gen 1, Gen 2, Gen 5, trust-reputation-service)
4. **Defer** any destructive cleanup (dropping Gen 4 columns) until after verification

### Blocked Items (deferred):
- Dropping `user_badges.entity_type/entity_id/is_active` (Gen 4) — defer until Gen 4 confirmed gone
- Dropping `trust_scores` legacy user_id columns — defer, additive preserves them
- Full Gen 1 legacy route deletion — separate concern (route-level, not schema)

**Estimated impact: ~24 ADD COLUMN statements + 3 indexes. No data loss. No table recreation. Safe to execute.**

---

*End of Phase 8.24 audit — no code, database, migration, or table changes were made.*