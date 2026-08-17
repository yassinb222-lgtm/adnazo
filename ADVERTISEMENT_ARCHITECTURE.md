# Advertisement Management System — Architecture

**Version:** 1.0
**Date:** 2026-08-09
**Author:** Adnazo Architecture
**Status:** Production-ready design

---

## 1. Overview

A production-grade Advertisement Management System with a strict lifecycle, status history, audit logging, versioning, automated moderation, quality scoring, search ranking, media processing, and analytics.

---

## 2. Business Rules — Advertisement Lifecycle

### Main path
```
DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → ACTIVE ⇄ PAUSED → ARCHIVED
```

### Rejection path
```
UNDER_REVIEW → REJECTED → EDITED → RESUBMITTED → UNDER_REVIEW
```

### Statuses
`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `ACTIVE`, `PAUSED`, `REJECTED`, `EDITED`, `RESUBMITTED`, `ARCHIVED`

### Transition validation
Every transition is validated against an allowed-transition map. Invalid transitions return an error with code `INVALID_STATUS_TRANSITION`.

---

## 3. Database Schema

### 3.1 `ad_status_history`
```sql
CREATE TABLE ad_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by INTEGER,
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ad_id) REFERENCES ads(id)
);
CREATE INDEX idx_ad_status_history_ad ON ad_status_history(ad_id);
```
**Rule:** Every status transition inserts a row. History is never overwritten.

### 3.2 `audit_logs`
```sql
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  ip_address TEXT,
  user_agent TEXT,
  metadata_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
```
Actions: `CREATE_AD`, `UPDATE_AD`, `DELETE_AD`, `APPROVE_AD`, `REJECT_AD`, `PAUSE_AD`, `ACTIVATE_AD`, `SUBMIT_AD`, `ARCHIVE_AD`, `DUPLICATE_AD`.

### 3.3 `ad_versions`
```sql
CREATE TABLE ad_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  version_number INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ad_id) REFERENCES ads(id)
);
CREATE UNIQUE INDEX idx_ad_versions_ad_version ON ad_versions(ad_id, version_number);
```
**Algorithm (before every update):**
```
BEGIN
  currentAd = load(ad)
  insert snapshot_json = JSON(currentAd)
  update ad
COMMIT
```

### 3.4 `ad_events`
```sql
CREATE TABLE ad_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  user_id INTEGER,
  event_type TEXT NOT NULL,  -- VIEW | CLICK | SHARE | FAVORITE | MESSAGE
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ad_id) REFERENCES ads(id)
);
CREATE INDEX idx_ad_events_ad ON ad_events(ad_id, event_type);
CREATE INDEX idx_ad_events_created ON ad_events(created_at);
```

### 3.5 `moderation_queue`
```sql
CREATE TABLE moderation_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',  -- pending | passed | rejected | flagged
  rule_results_json TEXT,
  reviewer_id INTEGER,
  reviewed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 3.6 Ads table additions
- `quality_score` INTEGER (0-100)
- `rank_score` REAL
- `search_vector` TEXT (normalized)
- `status` (lifecycle)
- `moderation_status`
- `rejection_reason`
- `approved_by`, `approved_at`, `published_at`, `expires_at`, `archived_at`, `updated_at`

---

## 4. Algorithms

### 4.1 Moderation Rule Engine
```
IF title length < 5        → REJECT (code: TITLE_TOO_SHORT)
IF description length < 30 → REJECT (code: DESCRIPTION_TOO_SHORT)
IF no image                → REJECT (code: NO_IMAGE)
IF duplicate (title + advertiser) → FLAG (code: DUPLICATE)
IF forbidden keyword found → REJECT (code: FORBIDDEN_CONTENT)
ELSE                       → PASS
```
Each rule result is persisted in `moderation_queue.rule_results_json`.

### 4.2 Quality Score (0-100)
```
score = (title_quality * 20)
      + (description_quality * 20)
      + (images_count * 10)
      + (video_bonus * 10)
      + (profile_verification * 20)
      + (category_accuracy * 20)
```
- `title_quality`: 0–1 (length ≥ 10 → 1, ≥5 → 0.5, else 0)
- `description_quality`: 0–1 (length ≥ 100 → 1, ≥30 → 0.5, else 0)
- `images_count`: min(count, 5) / 5
- `video_bonus`: 1 if video present else 0
- `profile_verification`: 1 if advertiser verified else 0
- `category_accuracy`: 1 if category matches known taxonomy else 0.5

### 4.3 Ranking Formula
```
rank_score = (views * 0.2)
           + (favorites * 2)
           + (messages * 3)
           + (quality_score * 5)
           + verification_bonus
```
`verification_bonus` = 50 if verified else 0. Search results sort by `rank_score DESC`.

### 4.4 Search Index / Normalization
```
normalize(text):
  lowercase
  remove accents (NFD + strip combining marks)
  remove extra spaces (collapse multiple whitespace)
  trim
```
Stored in `search_vector` combining `title, description, brand, category, city, country`.

---

## 5. Media Storage Structure
```
uploads/
  ads/
    ad_123/
      images/
        original/
        compressed/
        thumbnails/
      videos/
```
Metadata stored: `width, height, size, mime_type`.
Image processing (Sharp): `thumbnail 300x300`, `medium 800x800`, `large 1600x1600`.

---

## 6. Analytics & Dashboard KPIs
Tracked events: `VIEW`, `CLICK`, `SHARE`, `FAVORITE`, `MESSAGE` (stored in `ad_events`).

Advertiser dashboard KPIs:
- Total Ads, Active Ads, Views, CTR, Favorites, Messages, Conversion Rate, Top Performing Ad

```
CTR = clicks / views
Conversion Rate = messages / views
```

---

## 7. API Contracts

### Success
```json
{ "success": true, "data": {}, "meta": {}, "error": null }
```

### Error
```json
{ "success": false, "error": { "code": "", "message": "" } }
```

### Error codes
`NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `INVALID_STATUS_TRANSITION`, `MODERATION_REJECTED`, `INTERNAL_ERROR`

---

## 8. Folder Structure
```
advertisement-engine/            (new, production module)
  moderation.js                  (rule engine)
  scoring.js                     (quality + ranking)
  search.js                      (normalization + search vector)
  analytics.js                   (ad_events + KPIs)
  media.js                       (Sharp image processing)
  audit.js                       (audit log service)
  status-machine.js              (lifecycle transitions + history)
  index.js                       (router + API contracts)
migrations/
  advertisement_engine.sql       (schema)
test/
  advertisement-engine.test.js   (integration + workflow tests)
```

---

*End of Architecture Document*