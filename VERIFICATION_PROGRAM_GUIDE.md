# Verification Program Guide (Phase 15.0)

**Module:** `src/trust/verification-program.js`

## Verification Types

| Type | Badge |
|---|---|
| email | Verified User |
| phone | Verified User |
| government_id | Verified User |
| business_registration | Verified Business |
| address_proof | Trusted Seller |

## Workflow

1. User requests verification → `requestVerification(userId, type)`
2. Admin approves → `approveVerification(requestId, adminId)`
3. Admin rejects → `rejectVerification(requestId, adminId, reason)`
4. Reputation bonus applied on approval

## Functions

- `requestVerification(userId, verificationType, documentRef?)`
- `approveVerification(requestId, adminId, notes?)`
- `rejectVerification(requestId, adminId, reason)`
- `getVerificationStatus(userId)`
- `getVerificationHistory(userId, limit?)`

## Mobile

`VerificationScreen.tsx` — request flow with Adnazo branding

**Status:** ✅ Operational
