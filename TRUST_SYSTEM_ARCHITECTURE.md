# Trust, Reputation & Business Verification Engine — Architecture

**Version:** 1.0
**Date:** 2026-08-09
**Author:** Adnazo Architecture
**Status:** Pending approval — mandatory before subscriptions, payments, AI, or international expansion.

---

## 1. Overview

A world-class trust system modeled after Amazon Seller Reputation, Airbnb Trust, LinkedIn Verification, Upwork Reputation, and Google Business Profiles. It establishes business account types, a multi-level verification ladder, a trust score engine, reputation/reviews, public profiles, fraud detection, admin review, badges, and search ranking integration.

---

## 2. Business Rules

### 2.1 Account Types
| Type | Description |
|------|-------------|
| Individual | Personal seller, basic features |
| Professional | Freelancer / solo business |
| Business | Registered company |
| Enterprise | Large organization, advanced features |

Stored in `account_types` table with `features_json` describing capabilities.

### 2.2 Verification Levels
```
LEVEL 0 — Unverified
LEVEL 1 — Email Verified
LEVEL 2 — Phone Verified
LEVEL 3 — Identity Verified
LEVEL 4 — Business Verified
LEVEL 5 — Premium Verified
```
Each level is additive and must be earned in order. Higher levels unlock higher trust scores and search boosts.

### 2.3 Reviews
- 1–5 star rating
- One review per reviewer per target
- Fraud detection on review patterns

---

## 3. Database Design

### 3.1 `account_types`
```sql
CREATE TABLE account_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,          -- Individual | Professional | Business | Enterprise
  description TEXT,
  features_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 3.2 `verification_requests`
```sql
CREATE TABLE verification_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  verification_type TEXT NOT NULL,   -- email | phone | identity | business | premium
  level INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending',     -- pending | under_review | approved | rejected | needs_docs
  submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME,
  reviewed_by INTEGER,
  rejection_reason TEXT
);
CREATE INDEX idx_ver_requests_user ON verification_requests(user_id);
CREATE INDEX idx_ver_requests_status ON verification_requests(status);
```

### 3.3 `verification_documents`
```sql
CREATE TABLE verification_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  document_type TEXT NOT NULL,   -- national_id | passport | business_license | tax_document | utility_bill
  file_path TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending | approved | rejected
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_ver_docs_request ON verification_documents(request_id);
```

### 3.4 `reviews`
```sql
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reviewer_id INTEGER NOT NULL,
  target_user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL,          -- 1-5
  comment TEXT,
  status TEXT DEFAULT 'pending',    -- pending | approved | hidden
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(reviewer_id, target_user_id)
);
```

### 3.5 Users table additions
- `account_type` TEXT
- `verification_level` INTEGER (0-5)
- `email_verified` BOOLEAN
- `phone_verified` BOOLEAN
- `identity_verified` BOOLEAN
- `business_verified` BOOLEAN
- `premium_verified` BOOLEAN
- `trust_score` INTEGER (0-100)
- `risk_score` INTEGER
- `is_flagged` BOOLEAN
- `country`, `city`, `avatar_url`, `bio`

---

## 4. Trust Score Algorithm (0–100)

```
email_verified      +5
phone_verified      +10
identity_verified   +15
business_verified   +20
account_age_bonus   +10   (account older than 180 days)
successful_ads      +20   (>= 5 active/approved ads)
positive_reviews    +20   (avg rating >= 4.5 AND count >= 3)
low_reports         +20   (no recent reports / flagged)
                    ----
Max possible:       100
```
- `trust_score` is persisted and recomputed on verification changes, reviews, and ad approvals.
- Caps at 100, floors at 0.

---

## 5. Reputation System

- `reviews` table with 1–5 ratings.
- Public profile aggregates: `avg_rating`, `review_count`, `rating_distribution`.
- Reviews require a valid transaction context (reviewer has interacted with target).
- Fraud guard: one review per (reviewer, target); suspicious patterns flagged.

---

## 6. User Public Profile

Public endpoint returns:
- Trust score
- Verification level
- Reviews count
- Average rating
- Active ads count
- Join date
- Country
- City
- Badges

---

## 7. Fraud Detection Rules

Flag account when (increases `risk_score`):
- Too many rejected ads (> 5 in a period)
- Too many reports (> 3)
- Spam behavior (mass identical ads)
- Duplicate accounts (same email/phone/identity)

`risk_score` 0–100; high risk → `is_flagged = true` → reduced search ranking, stricter moderation.

---

## 8. Admin Review Center

- **GET** verification requests queue (pending / under_review)
- **POST** approve → bumps verification_level
- **POST** reject → stores rejection_reason
- **POST** request-more-documents → status `needs_docs`
- Admin can view submitted documents and flag fraud.

---

## 9. Badge System

| Badge | Condition |
|-------|-----------|
| Verified | email + phone verified |
| Business Verified | level 4 reached |
| Premium Verified | level 5 reached |
| Top Advertiser | top decile by successful ads |
| Trusted Seller | trust_score >= 70 AND risk_score < 30 |

Badges are derived and returned in profile/search payloads.

---

## 10. Search Integration

Search ranking bonus adds weight to:
- `trust_score`
- `verification_level`
- `review_score` (avg rating)

Combines with the existing ad `rank_score` (views, favorites, messages, quality).

---

## 11. API Contracts

Standard response:
```json
{ "success": true, "data": {}, "meta": {}, "error": null }
```

Key endpoints:
- `POST /api/trust/verification/request`
- `POST /api/trust/verification/documents` (upload)
- `GET /api/trust/verification/status`
- `GET /api/trust/profile/:id` (public profile)
- `POST /api/trust/reviews` (create review)
- `GET /api/trust/reviews/:userId`
- `GET /api/trust/score/:id`
- `GET /api/admin/trust/verifications` (admin queue)
- `POST /api/admin/trust/verifications/:id/approve`
- `POST /api/admin/trust/verifications/:id/reject`
- `POST /api/admin/trust/verifications/:id/request-docs`
- `GET /api/trust/badges/:id`

---

## 12. Scalability Plan

- **Indexed queries** on user_id, status, trust_score, verification_level.
- **Cached trust scores** recomputed asynchronously on events (not on every read).
- **Cron job** to recompute trust scores and expire stale reviews.
- **Document storage** on S3/object store with signed URLs; local uploads in development.
- **Rate-limited** review submission and verification requests to prevent abuse.

---

## 13. Implementation Plan (after approval)

1. Migration `trust_reputation_engine.sql` (tables + columns)
2. Backend module `trust-reputation-engine.js` (routes, trust score, fraud rules, badges, admin review)
3. Register in `server.js`
4. Tests `test/trust-reputation-engine.test.js`
5. Report `TRUST_SYSTEM_REPORT.md`

---

*End of Trust System Architecture — awaiting approval to implement.*