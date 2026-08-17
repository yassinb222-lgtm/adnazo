# Fraud Detection Report (Phase 15.0)

**Module:** `src/security/fraud-detection.js`

## Detection Signals

| Signal | Weight |
|---|---|
| Duplicate accounts | 40 |
| Review spam (>10/day) | 25 |
| Existing fraud flags | 10 each |
| Listing abuse (>20/hour) | 30 |
| Low quality listing | 10–15 |
| Duplicate listings | 35 |

## Risk Levels

| Level | Score Range |
|---|---|
| Low | 0–34 |
| Medium | 35–59 |
| High | 60–79 |
| Critical | 80–100 |

## Functions

- `analyzeUser(userId)` — user risk profile
- `analyzeListing(listingId, advertiserId)` — listing risk
- `calculateRiskScore(userId, listingId?)` — combined score
- `generateFraudReport(userId)` — full report with recommendations
- `flagUser(userId, flagType, riskLevel, reason)` — create flag

## Integration

- Review creation blocked at Critical risk
- Trust dashboard shows fraud flags
- Analytics tracks `fraud_event` type

**Status:** ✅ Operational
