# Trust Architecture (Phase 15.0)

**Status:** Adnazo Trust Ecosystem Operational

---

## Overview

Phase 15.0 adds an additive trust, reputation, verification, fraud detection, escrow, and dispute resolution foundation on top of existing Adnazo systems.

## Architecture Layers

```
┌─────────────────────────────────────────────────────────┐
│  Mobile App (TrustProfile, Reviews, Verification,       │
│              Dispute screens)                           │
├─────────────────────────────────────────────────────────┤
│  API Routes                                             │
│  • /api/reviews/*     review-routes.js                  │
│  • /api/disputes/*    dispute-routes.js                 │
│  • /api/trust/dashboard/*  trust-dashboard.js           │
├─────────────────────────────────────────────────────────┤
│  Services                                               │
│  • reputation-service.js                                │
│  • verification-program.js                              │
│  • fraud-detection.js                                   │
│  • escrow-service.js                                    │
├─────────────────────────────────────────────────────────┤
│  Analytics (event-tracker.js — trust events)            │
├─────────────────────────────────────────────────────────┤
│  SQLite (trust ecosystem tables)                        │
└─────────────────────────────────────────────────────────┘
```

## Database Tables

| Table | Purpose |
|---|---|
| `user_reputation` | Seller/buyer/trust scores and levels |
| `reputation_history` | Score change audit trail |
| `review_replies` | Review reply threads |
| `trust_verification_requests` | Verification program requests |
| `trust_verification_history` | Verification audit log |
| `dispute_cases` | Dispute resolution cases |
| `dispute_evidence` | Dispute evidence uploads |
| `trust_fraud_flags` | Fraud detection flags |
| `trust_escrow_holds` | Escrow architecture (no provider yet) |

## Trust Levels

New → Bronze → Silver → Gold → Platinum → Verified

## Backward Compatibility

- Existing `reviews`, `trust_scores`, `fraud_flags` tables unchanged
- Existing trust routes (`trust-reviews-routes`, `trust-reputation-engine`) remain active
- No auth, payment, or analytics breaking changes

## Apply Migration

```bash
node apply-trust-ecosystem.js
```

## Test

```bash
node test/trust-ecosystem-tests.js
```
