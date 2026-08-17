# D2 Step 9.6 — Subscription Table Authority Alignment Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–8 | COMPLETE and FROZEN |
| D2 Steps 9.1–9.5 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.5) | **494/494 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Discovery / Classification

| Location | Table | Operation | Purpose | Canonical/Legacy | Risk (before) |
|----------|-------|-----------|---------|------------------|---------------|
| `subscription-monetization-service.js` `cancelSubscription` | `user_subscriptions` | UPDATE/INSERT | Cancel + free downgrade | **Legacy write** | **HIGH** — canonical paid sub stayed active |
| `subscription-monetization-service.js` `getUserPlan` | `user_subscriptions` | SELECT | Entitlement (featured/pinned ads) | **Legacy read** | **HIGH** — stale legacy could grant paid access |
| `subscription-monetization-service.js` `getPaymentHistory` | `user_subscriptions` | JOIN | Payment history plan name | Legacy read | MEDIUM — wrong plan labels |
| `subscription-monetization-service.js` `getAdminRevenue` | `user_subscriptions` | COUNT | Admin metrics | Legacy read | MEDIUM — misleading counts |
| `src/utils/subscription-helpers.js` | `subscriptions` | SELECT | Ad limits, `/subscription/my` | **Canonical** | OK |
| `sub-middleware.js` | `subscriptions` | SELECT | Plan limits, analytics access | **Canonical** | OK |
| `billing-api.js` cancel/my-plan | `subscriptions` | UPDATE/SELECT | Cancel + plan read | **Canonical** | OK |
| `src/modules/payment/subscription-routes.js` | `subscriptions` | UPDATE | Cancel | **Canonical** | OK |
| `subscription-expiration-engine.js` | `subscriptions` | UPDATE/INSERT | Expire + free downgrade | **Canonical** | OK |
| `src/payments/subscription-checkout.js` | `subscriptions` | INSERT/UPDATE | D1 checkout/renewal | **Canonical (FROZEN)** | OK |
| `monetization-engine.js` | `subscriptions` | SELECT/UPDATE | Revenue/cancel | **Canonical** | OK |
| Migration scripts (`apply-usubs.js`, etc.) | `user_subscriptions` | CREATE | Schema bootstrap | Legacy infra | Low (not runtime entitlement) |
| `test/subscription-tests.js` | `user_subscriptions` | SELECT | Table existence check | Legacy | Low |

**Authority decision:** `subscriptions` is the sole source of truth for paid subscription entitlement. `user_subscriptions` is legacy, non-authoritative, and must not be read or written for entitlement in runtime service code.

## 3. Canonical Authority Decision

```
PAID ENTITLEMENT AUTHORITY = subscriptions (D1 provider-confirmed lifecycle)
LEGACY (non-authoritative)   = user_subscriptions (historical / migration artifact)
```

Documented in `subscription-monetization-service.js` via `CANONICAL_SUBSCRIPTION_TABLE` constant and header comment.

## 4. Unsafe Legacy Writes Discovered

| Function | Before | Impact |
|----------|--------|--------|
| `cancelSubscription(userId)` | `UPDATE user_subscriptions SET status='cancelled'` + `INSERT user_subscriptions` free row | Cancel API did not cancel canonical paid subscription |

## 5. Unsafe Legacy Reads Discovered

| Function | Before | Impact |
|----------|--------|--------|
| `getUserPlan(userId)` | `FROM user_subscriptions us ... status='active'` | Featured/pinned ads and `/subscriptions/my-plan` could use stale legacy paid plan while canonical sub was expired/cancelled |
| `getPaymentHistory(userId)` | `JOIN user_subscriptions` | Incorrect plan names on payment history |
| `getAdminRevenue()` | `COUNT user_subscriptions` | Admin dashboard counts diverged from canonical state |

## 6. Exact Changes Made

**File:** `subscription-monetization-service.js` (only runtime code modified)

1. **`cancelSubscription`** — Now updates `subscriptions` (status `cancelled`), inserts free plan into `subscriptions` if missing (matches billing-api / expiration pattern). No `user_subscriptions` writes.

2. **`getUserPlan` / new `getMyPlan`** — Reads active plan from `subscriptions` with guard:
   - `status = 'active'`
   - `end_date IS NULL OR end_date > datetime('now')`

3. **`hasPaidSubscription` / `getCanonicalActiveSubscription`** — New helpers for entitlement checks (price > 0, not Free).

4. **`getPaymentHistory`** — JOIN changed to `subscriptions`.

5. **`getAdminRevenue`** — Counts from `subscriptions`.

6. **Exports** — `CANONICAL_SUBSCRIPTION_TABLE`, `getMyPlan` (fixes broken route alias).

No schema changes. No data migration. No changes to frozen D1/D2 files.

## 7. Before/After Entitlement Flow

| Step | Before | After |
|------|--------|-------|
| User pays via D1 checkout | `subscriptions` activated | Unchanged |
| User cancels via `/api/subscriptions/cancel` | Legacy row cancelled; canonical may stay active | Canonical cancelled + free row in `subscriptions` |
| Entitlement check (`getUserPlan`) | Could read stale `user_subscriptions` | Reads `subscriptions` only |
| Legacy row exists alone | Could appear as paid | Ignored — no paid entitlement |
| Expiration job runs | Canonical expired | Unchanged |

## 8. Cancellation Behavior

- `POST /api/subscriptions/cancel` → `subscriptionMonetizationService.cancelSubscription`
- Sets all active canonical rows to `cancelled`
- Inserts active Free plan in `subscriptions` if none exists
- Does not touch `user_subscriptions`

## 9. Expiration Behavior

- Unchanged (Step 9.4 frozen): `subscription-expiration-engine.js` operates on `subscriptions` only

## 10. Renewal Behavior

- Unchanged (D1 frozen): `initiateRenewal()` → provider confirmation → `confirmFromProvider()` extends canonical `subscriptions.end_date`
- Verified: renewal does not create `user_subscriptions` rows (test 8)

## 11. Free-Plan Behavior

- Cancel and expiration both insert active Free plan into `subscriptions` (not `user_subscriptions`)
- Free plan does not grant paid entitlement (`hasPaidSubscription` returns false)

## 12. Data Migration Decision

**No migration performed.**

- `user_subscriptions` table retained (schema untouched)
- No DROP/DELETE/rename
- Stale legacy rows may remain in DB but are **non-authoritative**
- Future reconciliation documented as optional follow-up (OUT OF SCOPE)

## 13. Idempotency / Concurrency

- Cancel: idempotent on already-cancelled canonical rows (UPDATE matches `status='active'` only)
- Free insert: guarded by existing active free check
- Expiration concurrency: unchanged from Step 9.4 (test 15 PASS)

## 14. New Tests

`test/d2-step9-6-subscription-authority-tests.js` — **20/20 PASS**

Covers canonical entitlement, legacy divergence immunity, renewal/cancel/expiration, static audits, and D1/D2 regression guards.

## 15. Full Regression Results

| Suite | Result |
|-------|--------|
| d2-step9-6-subscription-authority-tests.js | **20/20 PASS** |
| d2-step9-5 through d2-step1 (all prior D2 suites) | **ALL PASS** |
| subscription-payment-flow-tests.js | **44/44 PASS** |
| payment-integration-tests.js | **PASS** |
| subscription-tests.js | **56/56 PASS** |
| run-tests.js | **69/69 PASS** |
| payment-financial-platform.test.js | **11/11 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

**D2 security aggregate (Steps 1–9.6): 514/514 PASS** (494 + 20)

## 16. Static Repository Audit

Runtime subscription authority files audited — **zero** `INSERT/UPDATE user_subscriptions` in:
- `subscription-monetization-service.js`
- `subscription-routes.js`
- `billing-api.js`
- `subscription-helpers.js`
- `subscription-expiration-engine.js`

`subscription-monetization-service.js` documents `CANONICAL: subscriptions` and exports `CANONICAL_SUBSCRIPTION_TABLE`.

## 17. Remaining Legacy References

| Location | Type | Status |
|----------|------|--------|
| `migrations/create_user_subscriptions.sql` | Schema | Retained — not runtime authority |
| `apply-usubs.js`, `apply-user-subs.js` | Migration scripts | Retained — not runtime |
| `test/subscription-tests.js` | Table existence | Retained — informational |
| DB rows in `user_subscriptions` | Data | May exist — non-authoritative |

## 18. Remaining Risks

| Risk | Status |
|------|--------|
| Stale `user_subscriptions` data in production DB | Documented — no auto-reconciliation (OUT OF SCOPE) |
| `subscription-billing.js` uses status `canceled` vs `cancelled` in some paths | Pre-existing inconsistency — OUT OF SCOPE Step 9.7 |
| Recurring billing / auto-renewal hardening | OUT OF SCOPE — D2 Step 9.7 |
| `getUserSubscription` in subscription-helpers does not filter `end_date` | Pre-existing; expiration marks `expired`; monetization service now filters end_date |

## 19. D1 Compatibility

- `subscription-checkout.js` unchanged
- Provider-confirmed activation/renewal unchanged
- No automatic paid renewal introduced

## 20. D2 Steps 1–9.5 Compatibility

- All prior regression suites pass without modification
- Wallet withdraw (9.5), expiration wiring (9.4), payment job (9.3), PF webhook (9.2), enterprise refund (9.1) unchanged

## 21. Final Status

**D2 STEP 9.6 — COMPLETE**

Paid subscription entitlement is now consistently sourced from canonical `subscriptions`. Legacy `user_subscriptions` is no longer read or written for cancel, plan resolution, payment history joins, or admin subscription counts in the monetization service.

**D2 STEP 9.7 — NOT STARTED**
