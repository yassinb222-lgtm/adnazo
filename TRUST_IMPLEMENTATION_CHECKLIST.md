# Trust System Implementation Checklist

**Date:** 2026-08-09
**Status:** Ready for implementation (Architecture V3 approved)

---

## 1. Tables
- [ ] `account_types` (Individual, Professional, Business, Enterprise)
- [ ] `verification_requests` (+ deleted_at)
- [ ] `verification_history`
- [ ] `verification_documents` (document_hash, expires_at)
- [ ] `reviews` (verified_review, status, deleted_at)
- [ ] `trust_audit_logs` (+ deleted_at)
- [ ] `fraud_events` (+ deleted_at)
- [ ] `badges` (dynamic, requirements_json)
- [ ] `user_badges`
- [ ] `trust_score_history`
- [ ] `reputation_snapshots`
- [ ] Users table columns (account_type, verification_level, verified flags L1–L7, trust_score, trust_score_last_calculated, trust_tier, risk_score, is_flagged, country, city, avatar_url, bio)

## 2. Indexes
- [ ] `verification_requests(user_id)`, `(status)`
- [ ] `verification_history(user_id)`
- [ ] `verification_documents(request_id)`
- [ ] `reviews(target_user_id)`, UNIQUE(reviewer_id, target_user_id)
- [ ] `fraud_events(user_id)`, `(event_type)`
- [ ] `trust_score_history(user_id)`
- [ ] `reputation_snapshots(user_id, snapshot_date)`
- [ ] `user_badges(user_id)`, UNIQUE(user_id, badge_id)

## 3. APIs
- [ ] `POST /api/trust/verification/request`
- [ ] `POST /api/trust/verification/documents`
- [ ] `GET /api/trust/verification/status`
- [ ] `GET /api/trust/profile/:id`
- [ ] `POST /api/trust/reviews`
- [ ] `GET /api/trust/reviews/:userId`
- [ ] `GET /api/trust/score/:id`
- [ ] `GET /api/trust/score/history/:id`
- [ ] `GET /api/trust/tier/:id`
- [ ] `GET /api/trust/snapshots/:id`
- [ ] `GET /api/trust/badges/:id`
- [ ] `GET /api/admin/trust/verifications`
- [ ] `POST /api/admin/trust/verifications/:id/approve`
- [ ] `POST /api/admin/trust/verifications/:id/reject`
- [ ] `POST /api/admin/trust/verifications/:id/request-docs`
- [ ] `GET /api/admin/trust/fraud-events`
- [ ] `GET /api/admin/trust/reviews`
- [ ] `GET /api/admin/trust/events`

## 4. Services
- [ ] Trust score engine (weighted 0–100) + tier derivation
- [ ] Verification workflow (request → review → level bump)
- [ ] Review system (verified_review, moderation)
- [ ] Fraud engine (risk_score, fraud_events)
- [ ] Badge engine (dynamic evaluation)
- [ ] Reputation snapshots (daily)
- [ ] Event emitter (UserVerified, TrustScoreChanged, BadgeAwarded, ReviewCreated, ReviewApproved, FraudDetected)

## 5. Events
- [ ] `UserVerified` — on verification level change
- [ ] `TrustScoreChanged` — on trust score recompute
- [ ] `BadgeAwarded` — on badge award
- [ ] `ReviewCreated` — on review submission
- [ ] `ReviewApproved` — on review approval
- [ ] `FraudDetected` — on fraud event
- [ ] Standard payload: event, version, occurredAt, aggregateId, data, metadata

## 6. Tests
- [ ] Verification workflow (request → approve → level bump + history)
- [ ] Trust score weighted formula + tier
- [ ] Trust score history recording
- [ ] Review creation (verified_review) + moderation
- [ ] Fraud detection (document hash dup, mass reports)
- [ ] Badge award
- [ ] Reputation snapshot
- [ ] Soft-delete (reviews, requests, fraud, audit)
- [ ] Event emission

## 7. Security Checks
- [ ] Ownership: users only access own verification/reviews
- [ ] Admin-only review/fraud endpoints
- [ ] Document upload validation (type, size, hash)
- [ ] Rate limiting on verification requests & reviews
- [ ] Soft-delete to preserve audit trail
- [ ] Input validation (rating 1–5, verification_type allowed)

---

*Checklist generated before implementation per Architecture V3.*