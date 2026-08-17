# D2 Step 9.8 — Monetization Refund & Boost Path Hardening Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–9.7 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.7) | **544/544 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Discovery Findings

Repository-wide audit identified two critical monetization bypass paths in `monetization-engine.js`:

1. **`refund()` / `POST /api/billing/refunds`** — inserted `refunds` with `status='issued'` immediately, with no provider call, no ownership check, and client-controlled `amount`.
2. **`POST /api/billing/boosts`** — inserted `ad_boosts` as immediately active with computed price but **no payment collection or provider confirmation**.

Safer paths already in place (unchanged):

- `confirmLegacyPayment()` — provider-gated invoice/payment completion (**A**)
- `processPayment()` — disabled (**F**)
- Enterprise `refundPayment()` via `POST /api/payments/refund` — provider-gated (**A**, Step 9.1 frozen)
- `subscription-monetization-service.featureAd/pinAd` — plan entitlement only (**B**)

## 3. Monetization/Refund/Boost Paths Inspected

| Path | Location | Before | After |
|------|----------|--------|-------|
| `refund()` | monetization-engine.js | **C** | **F** — throws disabled |
| `POST /api/billing/refunds` | monetization-engine.js | **C** | **A** — provider-gated service |
| `POST /api/billing/boosts` | monetization-engine.js | **C** | **A-init** — pending payment + pending boost |
| `POST /api/billing/boosts/confirm` | monetization-engine.js (new) | — | **A** — provider verify → activate |
| `refundMonetizationPayment()` | monetization-financial-service.js (new) | — | **A** |
| `initiateBoostPurchase()` | monetization-financial-service.js (new) | — | **A-init** |
| `confirmBoostPurchase()` | monetization-financial-service.js (new) | — | **A** |
| `confirmLegacyPayment()` | monetization-engine.js | **A** | **A** (unchanged) |
| `initiateLegacyPayment()` | monetization-engine.js | **A-init** | **A-init** (unchanged) |
| Enterprise refund | enterprise-payment-service.js | **A** | **A** (frozen) |
| PF `/api/refunds` shadow router | payment-financial-platform.js | **C** | **C** (out of 9.8 scope) |
| `payment-service.refundPayment()` | payment-service.js | **C** | **C** (D1 frozen) |

## 4. A–G Classification Summary

| Class | Paths |
|-------|-------|
| **A** | Monetization refund route, boost confirm, legacy payment verify, enterprise refund, subscription checkout |
| **B** | Plan entitlements, renewal events, revenue snapshots |
| **C** | PF unsigned webhook refund (deferred), D1 payment-service refund reorder (deferred) |
| **D** | GET billing plans/invoices/entitlements |
| **E** | Test fixtures |
| **F** | `refund()`, `processPayment()`, legacy renewal jobs |
| **G** | None remaining in monetization refund/boost scope |

## 5. Vulnerabilities Found & Fixed

| ID | Vulnerability | Fix |
|----|---------------|-----|
| V-98-1 | Refund issued without provider confirmation | Pending refund → provider `refundPayment()` → guarded settlement |
| V-98-2 | No payment ownership on refund | `WHERE id=? AND user_id=req.user.id` |
| V-98-3 | Client-controlled refund amount | Amount derived from DB payment only |
| V-98-4 | Boost activated without payment | `pending_payment` boost + pending payment; activate only after provider verify |
| V-98-5 | Client completion injection on refund/boost routes | Extended `assertNoClientCompletion` + route rejection |

## 6. Files Modified

| File | Change |
|------|--------|
| `src/payments/monetization-financial-service.js` | **NEW** — provider-gated refund & boost service |
| `monetization-engine.js` | Disabled `refund()`, hardened routes, added `/billing/boosts/confirm` |
| `src/payments/payment-schema-reconcile.js` | Additive `refunds.payment_id` column reconcile |
| `test/d2-step9-8-monetization-refund-boost-tests.js` | **NEW** — 38 tests |

## 7. Functions Modified

| Function | File | Change |
|----------|------|--------|
| `refund()` | monetization-engine.js | Throws disabled |
| `assertNoClientCompletion()` | monetization-engine.js | Added refund_status, provider_status, refunded |
| `refundMonetizationPayment()` | monetization-financial-service.js | New |
| `settleMonetizationRefund()` | monetization-financial-service.js | New |
| `initiateBoostPurchase()` | monetization-financial-service.js | New |
| `confirmBoostPurchase()` | monetization-financial-service.js | New |
| `creditWalletRefund()` | monetization-financial-service.js | New |
| `reconcilePaymentSchema()` | payment-schema-reconcile.js | Adds `refunds.payment_id` if missing |

## 8. Routes Modified

| Method | Route | Change |
|--------|-------|--------|
| POST | `/api/billing/refunds` | Async provider-gated refund via service |
| POST | `/api/billing/boosts` | Initiate pending boost + pending payment |
| POST | `/api/billing/boosts/confirm` | **NEW** — provider confirm → activate boost |

## 9. Before/After Lifecycle

### Refund

**Before:** request → INSERT refund `issued` → done (no provider, no wallet)

**After:** request → ownership verify → INSERT refund `pending` → provider `refundPayment()` → on success: UPDATE refund `completed` + payment `refunded` + wallet credit (once)

### Paid Boost

**Before:** request → INSERT boost `active` immediately (no payment)

**After:** request → ownership verify → INSERT boost `pending_payment` + payment `pending` → provider `verifyPayment()` → on success: payment `completed` + boost `active` with starts_at/ends_at

## 10. Provider Confirmation Behavior

- Refunds call `createPaymentProvider().refundPayment()`; settlement only when status ∈ `{succeeded, completed, COMPLETED, 00}`.
- Boost confirmation calls `verifyPayment()`; activation only on confirmed payment status.
- Pending/processing provider states leave financial records unchanged.
- Failed provider states mark refund/payment failed without wallet credit.
- `assertProductionProviderReady()` enforced before provider calls.

## 11. Wallet Behavior

- Wallet credited only in `settleMonetizationRefund()` after provider-confirmed refund.
- Reference: `REFUND-MON-{refundId}` — duplicate credit prevented by reference guard.
- Pending/failed/provider-unavailable refunds: wallet balance unchanged (verified via SQLite in tests).

## 12. Boost Behavior

- Boost status: `pending_payment` → `active` (confirmed) or `failed` (provider failed).
- Price computed server-side from boost type multiplier × days.
- Payment linked via `transaction_id` prefix `BOOST-{boostId}-`.
- Concurrent/repeated confirmation idempotent via `WHERE status='pending_payment'` guards.

## 13. Authentication/Ownership

- Identity from `req.user.id` only.
- Client `user_id` / `userId` rejected on refund and boost routes.
- Payment and ad ownership verified against authenticated user before any mutation.

## 14. Amount Integrity

- Refund amount always read from `payments.amount` in DB.
- Client `amount` parameter ignored on refund route.
- Boost price computed server-side; never trusted from client.

## 15. Idempotency/Concurrency

- Refund settlement: `UPDATE refunds WHERE id=? AND status='pending'`.
- Payment refund: `WHERE payment_status='completed'`.
- Boost activation: `WHERE status='pending_payment'`.
- Already-refunded payments return `already_refunded: true`.
- Concurrent tests confirm single wallet credit and single boost activation.

## 16. Production Provider Guard

- `assertProductionProviderReady()` called before provider operations.
- Production without Stripe credentials throws `PROVIDER_NOT_CONFIGURED`.
- Test 35 verifies production fail-closed behavior.

## 17. New Tests

**File:** `test/d2-step9-8-monetization-refund-boost-tests.js`

| Section | Tests | Count |
|---------|-------|-------|
| A — Discovery/static safety | 1–5 | 5 |
| B — Authentication/ownership | 6–10 | 5 |
| C — Refund | 11–20 | 10 |
| D — Boost/promotion | 21–28 | 8 |
| E — Wallet/credit | 29–33 | 5 |
| F — Provider/production | 34–35 | 2 |
| G — Regression | 36–38 | 3 |
| **Total** | | **38** |

All 38 tests include SQLite before/after assertions where applicable.

## 18. Full Regression

| Suite | Result |
|-------|--------|
| d2-step9-8-monetization-refund-boost-tests.js | **38/38 PASS** |
| d2-step9-7 through d2-step1 (16 files) | **544/544 PASS** |
| subscription-payment-flow-tests.js | **44/44 PASS** |
| payment-integration-tests.js | **69/69 PASS** |
| subscription-tests.js | **11/11 PASS** |
| run-tests.js | **56/56 PASS** |
| payment-financial-platform.test.js | **16/16 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

**D2 security aggregate (Steps 1–9.8): 582/582 PASS** (544 + 38)

## 19. Remaining Risks

| Risk | Severity | Notes |
|------|----------|-------|
| PF unsigned webhook refund path | MEDIUM | Out of Step 9.8 scope; Step 9.2 hardened PF webhook for payments |
| D1 `payment-service.refundPayment()` status reorder | LOW | D1 frozen; enterprise path is canonical for HTTP refunds |
| Mixed `refunds` table schemas (payment_id vs transaction_id) | LOW | Additive reconcile adds `payment_id`; monetization uses payment_id |

## 20. Files Not Modified

- `src/payments/subscription-checkout.js` (D1 frozen)
- `src/payments/webhook-handler.js` (D1 frozen)
- `payment-service.js` (D1 frozen)
- `enterprise-payment-service.js` refund paths (Step 9.1 frozen)
- `src/payments/recurring-billing-scheduler.js` (Step 9.7 frozen)
- Database migrations (no schema migration files; additive reconcile only)
- Previous D2 test suites (except new 9.8 file)

## 21. D1 Compatibility

- Subscription checkout/confirm paths unchanged.
- D1 webhook handler unchanged.
- Enterprise payment create/verify unchanged.

## 22. D2 Steps 1–9.7 Compatibility

All prior D2 suites remain green. No changes to frozen Step 9.1–9.7 implementations.

---

**D2 STEP 9.8 — COMPLETE**

**D2 STEP 9.9 — NOT STARTED**
