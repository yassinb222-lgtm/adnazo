# Trust, Reputation & Business Verification Engine — Architecture V2

**Version:** 2.0
**Date:** 2026-08-09
**Author:** Adnazo Architecture
**Status:** Pending final approval — incorporates all 12 conditional-approval improvements.

---

## 1. Overview

A world-class, future-proofed trust system (Amazon Seller, Airbnb, LinkedIn, Upwork, Google Business) with a full verification ladder, weighted trust scoring, immutable history, fraud engine, dynamic badges, and search integration. Supports global readiness.

---

## 2. Verification Levels (future-proofed)

```
LEVEL 0  Unverified
LEVEL 1  Email Verified
LEVEL 2  Phone Verified
LEVEL 3  Identity Verified
LEVEL 4  Business Verified
LEVEL 5  Premium Verified
LEVEL 6  Government Verified
LEVEL 7  Enterprise Verified
```

Levels are additive and earned in order. Model is extensible (new levels require no schema redesign — backed by a `verification_types` reference table).

---

## 3. Database Design

### 3.1 `account_types`
`id, name, description, features_json, created_at`
Types: Individual, Professional, Business, Enterprise.

### 3.2 `verification_requests`
`id, user_id, verification_type, level, status (pending|under_review|approved|rejected|needs_docs), submitted_at, reviewed_at, reviewed_by, rejection_reason`

### 3.3 `verification_history` *(new)*
```sql
CREATE TABLE verification_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  old_level INTEGER,
  new_level INTEGER NOT NULL,
  changed_by INTEGER,
  reason TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_ver_history_user ON verification_history(user_id);
```
**Rule:** Every verification level change is recorded. Never lost.

### 3.4 `verification_documents`
`id, request_id, document_type, file_path, status, document_hash (new), expires_at (new), created_at`
- `document_hash` → duplicate document detection.
- `expires_at` → documents requiring renewal (e.g., licenses).
- Document types: national_id, passport, business_license, tax_document, utility_bill.

### 3.5 `reviews`
`id, reviewer_id, target_user_id, rating (1-5), comment, status, verified_review (new), created_at`
- `verified_review` = true only if reviewer had a real interaction (message, purchase, lead, business transaction).
- `review_status`: pending, approved, hidden, reported.
- UNIQUE(reviewer_id, target_user_id).

### 3.6 `trust_audit_logs` *(new)*
```sql
CREATE TABLE trust_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,      -- VERIFICATION_CHANGE | TRUST_SCORE_CHANGE | BADGE_CHANGE | REVIEW_MODERATION
  entity_type TEXT,
  entity_id INTEGER,
  metadata_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_trust_audit_user ON trust_audit_logs(user_id);
```

### 3.7 `fraud_events` *(new)*
```sql
CREATE TABLE fraud_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  event_type TEXT NOT NULL,  -- duplicate_identity | duplicate_phone | mass_reporting | review_manipulation | spam_ads
  severity TEXT DEFAULT 'low',  -- low | medium | high | critical
  details_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_fraud_events_user ON fraud_events(user_id);
CREATE INDEX idx_fraud_events_type ON fraud_events(event_type);
```

### 3.8 `badges` *(dynamic, new)*
```sql
CREATE TABLE badges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  requirements_json TEXT,   -- rule definition (conditions to earn)
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE user_badges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  badge_id INTEGER NOT NULL,
  awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, badge_id)
);
```

### 3.9 `trust_score_history` *(new)*
```sql
CREATE TABLE trust_score_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  old_score INTEGER,
  new_score INTEGER NOT NULL,
  reason TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_trust_score_hist_user ON trust_score_history(user_id);
```

### 3.10 Users table additions
`account_type, verification_level, email_verified, phone_verified, identity_verified, business_verified, premium_verified, government_verified, enterprise_verified, trust_score, trust_score_last_calculated (new), risk_score, is_flagged, country, city, avatar_url, bio`

---

## 4. Weighted Trust Score Algorithm (0–100)

Score computed from weighted normalized factors:

```
trust_score = SUM( factor_weight * normalized_factor_value )

factors:
  verification_weight    (0-30)  based on verification_level
  account_age_weight     (0-10)  account age
  successful_ads_weight  (0-20)  active/approved ads
  review_weight          (0-20)  avg rating + verified review count
  report_weight          (0-15)  inverse of reports
  fraud_weight           (0-10)  inverse of risk_score
  activity_weight        (0-5)   recent activity
  -----------------------------
  Max: 100
```

- Both `trust_score` and `trust_score_last_calculated` stored.
- Recomputed on: verification change, review approval, ad approval, fraud event, and via cron.
- Trust score changes recorded in `trust_score_history` and `trust_audit_logs`.

---

## 5. Reviews & Reputation System

- 1–5 star ratings.
- **`verified_review`** only for real interactions (message, purchase, lead, transaction).
- One review per (reviewer, target).
- `review_status`: pending → approved | hidden | reported.
- Public profile aggregates avg_rating, review_count, distribution.

---

## 6. User Public Profile

Returns: trust_score, verification_level, reviews count, average rating, active ads, join date, country, city, badges.

---

## 7. Fraud Engine

`fraud_events` records with severity:
- `duplicate_identity` — same document_hash across users
- `duplicate_phone` — same verified phone across accounts
- `mass_reporting` — user reports > N in window
- `review_manipulation` — coordinated self-reviews / fake reviews
- `spam_ads` — mass identical ads

Each event increases `risk_score`; high risk → `is_flagged = true`.

---

## 8. Admin Review Center

- Queue of verification_requests (pending/under_review).
- Approve → bump level + record verification_history + trust_audit_log.
- Reject → store reason + history.
- Request more documents → status `needs_docs`.
- View documents, review fraud_events, moderate reviews.

---

## 9. Badge Engine (dynamic)

`badges` table stores name, icon, requirements_json. `user_badges` maps awards. Badges are evaluated by the engine, not hardcoded. Example badges: Verified, Business Verified, Premium Verified, Top Advertiser, Trusted Seller, Government Verified, Enterprise Verified.

---

## 10. Search Integration — Ranking Formula

```
final_rank = ad_rank * 0.7
           + trust_score_bonus * 0.2
           + review_score_bonus * 0.1
```
- `ad_rank` = existing ad rank (views, favorites, messages, quality).
- `trust_score_bonus` = normalized trust_score (0-100 → 0-1 scale).
- `review_score_bonus` = normalized avg rating (1-5 → 0-1).
- **Exact weighting documented:** 70% ad rank, 20% trust, 10% reviews.

---

## 11. Global Readiness

- `verification_types` and `account_types` as reference tables (no hardcoding).
- `document_type` open-ended (country-specific documents supported).
- `country`, `city`, `language` fields on user profile.
- No schema redesign required to add countries, languages, or document types.

---

## 12. API Contracts

Standard: `{ success: true, data, meta, error: null }`

- `POST /api/trust/verification/request`
- `POST /api/trust/verification/documents`
- `GET /api/trust/verification/status`
- `GET /api/trust/profile/:id`
- `POST /api/trust/reviews`
- `GET /api/trust/reviews/:userId`
- `GET /api/trust/score/:id`
- `GET /api/trust/score/history/:id`
- `GET /api/trust/badges/:id`
- `GET /api/admin/trust/verifications` (queue)
- `POST /api/admin/trust/verifications/:id/approve`
- `POST /api/admin/trust/verifications/:id/reject`
- `POST /api/admin/trust/verifications/:id/request-docs`
- `GET /api/admin/trust/fraud-events`
- `GET /api/admin/trust/reviews`

---

## 13. Scalability Plan

- Indexed queries; cached trust scores; async recompute on events; cron for expiry/recompute.
- Immutable history tables for analytics.
- Object-store documents with signed URLs, `document_hash` for dedup.

---

## 14. Implementation Plan (after final approval)

1. Migration `trust_reputation_engine.sql` (all new tables + columns)
2. Backend module `trust-reputation-engine.js` (weighted score, verification history, fraud, dynamic badges, admin review, search rank)
3. Register in `server.js`
4. Tests `test/trust-reputation-engine.test.js`
5. Report `TRUST_SYSTEM_REPORT.md`

---

*End of Trust System Architecture V2 — awaiting final approval.*