# Trust, Reputation & Business Verification Engine — Architecture V3 (FINAL)

**Version:** 3.0
**Date:** 2026-08-09
**Author:** Adnazo Architecture
**Status:** FINAL APPROVED — implementation may begin after this document.

---

## 1. Overview

Final architecture for the Trust, Reputation & Business Verification Engine. Builds on V2 and adds event-driven design, trust tiers, reputation snapshots, and soft-delete policy. All V2 features (verification levels L0–L7, verification_history, weighted trust_score, verified reviews, trust_audit_logs, fraud_events, dynamic badges, trust_score_history, document_hash/expires_at, search ranking formula, global readiness) remain in force.

---

## 2. Event-Driven Design (NEW)

Domain events emitted for asynchronous subscribers (AI, Notifications, Analytics, Payments).

### Events
- `UserVerified`
- `TrustScoreChanged`
- `BadgeAwarded`
- `ReviewCreated`
- `ReviewApproved`
- `FraudDetected`

### Event Payload Structure
```json
{
  "event": "UserVerified",
  "version": 1,
  "occurredAt": "2026-08-09T12:00:00Z",
  "aggregateId": "user:1234",
  "data": {
    "userId": 1234,
    "verificationLevel": 4,
    "memberNumber": 444
  },
  "metadata": {
    "source": "trust-reputation-engine",
    "traceId": "abc-123"
  }
}
```
Events are published to an internal event bus (in-process EventEmitter now; swappable to message queue like RabbitMQ/Kafka later). Subscribers: Notifications, Analytics, AI, Payments.

---

## 3. Trust Tiers (NEW)

In addition to `trust_score` (0–100), a `trust_tier` is derived:

| Tier | trust_score threshold |
|------|------------------------|
| Bronze | 0 – 39 |
| Silver | 40 – 59 |
| Gold | 60 – 79 |
| Platinum | 80 – 89 |
| Diamond | 90 – 100 |

Stored on user; recomputed whenever trust_score changes.

---

## 4. Reputation Snapshots (NEW)

### `reputation_snapshots`
```sql
CREATE TABLE reputation_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  trust_score INTEGER,
  review_score REAL,
  verification_level INTEGER,
  snapshot_date DATE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, snapshot_date)
);
CREATE INDEX idx_rep_snapshots_user ON reputation_snapshots(user_id);
```
Used for historical analytics. A daily cron populates one snapshot per user per day.

---

## 5. Soft-Delete Policy (NEW)

The following tables use `deleted_at` (NULL = active) instead of hard DELETE:
- `reviews`
- `verification_requests`
- `fraud_events`
- `trust_audit_logs`

All queries filter `WHERE deleted_at IS NULL`. Data is preserved for audit and analytics.

---

## 6. Database Summary (all tables)

- `account_types`
- `verification_requests` (+ deleted_at)
- `verification_history`
- `verification_documents`
- `reviews` (+ verified_review, status, deleted_at)
- `trust_audit_logs` (+ deleted_at)
- `fraud_events` (+ deleted_at)
- `badges`
- `user_badges`
- `trust_score_history`
- `reputation_snapshots` (NEW)
- Users table additions (account_type, verification_level, verified flags L1–L7, trust_score, trust_score_last_calculated, trust_tier (NEW), risk_score, is_flagged, country, city, avatar_url, bio)

---

## 7. Trust Score Algorithm (weighted, 0–100)

```
trust_score = SUM( factor_weight * normalized_factor )

verification_weight  (0-30)
account_age_weight   (0-10)
successful_ads_weight(0-20)
review_weight        (0-20)
report_weight        (0-15)
fraud_weight         (0-10)
activity_weight      (0-5)
Max: 100
```
`trust_tier` derived from thresholds. `trust_score_last_calculated` stored. Changes recorded in `trust_score_history` + `trust_audit_logs` + event `TrustScoreChanged`.

---

## 8. Search Integration (ranking)

```
final_rank = ad_rank * 0.7 + trust_score_bonus * 0.2 + review_score_bonus * 0.1
```
Trust tier also acts as a tiebreaker.

---

## 9. API Contracts

Standard `{ success, data, meta, error }`. All V2 endpoints plus:
- `GET /api/trust/tier/:id`
- `GET /api/trust/snapshots/:id`
- `GET /api/admin/trust/events` (recent domain events)

---

## 10. Implementation Plan

Proceed per `TRUST_IMPLEMENTATION_CHECKLIST.md`:
1. Migration `trust_reputation_engine.sql`
2. Backend module `trust-reputation-engine.js` (+ event emitter)
3. Register in `server.js`
4. Tests `test/trust-reputation-engine.test.js`
5. Report `TRUST_SYSTEM_REPORT.md`

---

*End of Trust System Architecture V3 — FINAL. Implementation may begin.*