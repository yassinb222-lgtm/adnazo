# Reputation System Report (Phase 15.0)

**Module:** `src/trust/reputation-service.js`

## Features

- Seller reputation score (0–100)
- Buyer reputation score (0–100)
- Combined trust score
- Dynamic score calculation with review averages
- Positive/negative event scoring
- Fraud penalties
- Full reputation history

## Trust Levels

| Level | Min Score |
|---|---|
| New | 0 |
| Bronze | 40 |
| Silver | 55 |
| Gold | 70 |
| Platinum | 85 |
| Verified | 95 (or verified badge + 40+) |

## API Functions

| Function | Description |
|---|---|
| `calculateScore(userId)` | Recalculate all scores |
| `updateScore(userId, eventType, ...)` | Apply event delta |
| `getUserTrustLevel(userId)` | Return level string |
| `getReputationHistory(userId, limit)` | Audit history |
| `getUserReputation(userId)` | Full reputation object |

## Score Events

POSITIVE_REVIEW, NEGATIVE_REVIEW, VERIFICATION, DISPUTE_WON, DISPUTE_LOST, FRAUD_PENALTY, COMPLETED_SALE, COMPLETED_PURCHASE

**Status:** ✅ Operational
