# D2 Step 9.1 — Enterprise Refund Hardening Report

**Date:** 2026-08-16  
**Scope:** D2 Step 9.1 only — enterprise refund lifecycle hardening

---

## 1. Baseline

Before Step 9.1:

| Metric | Result |
|--------|--------|
| Security aggregate | **405/405 PASS** |
| Commerce platform | **560/560 PASS** |
| All 14 regression suites | **PASS** |

After Step 9.1:

| Metric | Result |
|--------|--------|
| New Step 9.1 suite | **18/18 PASS** |
| Security aggregate | **423/423 PASS** (405 + 18) |
| Commerce platform | **560/560 PASS** |
| All 14 prior regression suites | **PASS** (unchanged) |

---

## 2. Vulnerability Before Fix

### Problem

`enterprise-payment-service.refundPayment()` and `processRefund()` performed **immediate financial settlement** on API call:

1. Set `payment_transactions.status = 'refunded'` without provider call
2. Inserted `refunds` row with `status = 'completed'`
3. Credited wallet balance immediately

`POST /api/payments/refund` called this synchronously **without** passing `userId` from JWT (ownership was optional), allowing:

- Refund completion without provider proof
- Instant wallet credit on HTTP request alone
- No idempotency guards on wallet credit
- No pending/failed provider state handling

This violated the D1/D2 invariant: **no financial settlement without provider confirmation**.

---

## 3. Files Inspected

| File | Purpose |
|------|---------|
| `enterprise-payment-service.js` | Refund implementation, wallet credit, `assertNoClientCompletion` |
| `src/modules/payment/payment-routes.js` | `POST /api/payments/refund` route |
| `src/payments/payment-provider.js` | Provider factory |
| `src/payments/providers/stripe-provider.js` | `refundPayment()` return statuses |
| `src/payments/providers/paypal-provider.js` | Mock/live refund statuses |
| `payment-service.js` | D1 refund path (not modified — frozen) |
| `src/modules/payment/refund-routes.js` | Order refund routes (separate domain) |
| `test/d2-step3-enterprise-payment-tests.js` | Step 3 verify semantics baseline |
| `test-enterprise-payment.js` | Legacy script (not in regression suite) |

---

## 4. Files Modified

| File | Change |
|------|--------|
| `enterprise-payment-service.js` | Secure async refund lifecycle, settlement helpers, extended client-input guards |
| `src/modules/payment/payment-routes.js` | Async route, JWT ownership, status codes, client field rejection |

---

## 5. Files Added

| File | Purpose |
|------|---------|
| `test/d2-step9-1-enterprise-refund-tests.js` | 18 security/regression tests |
| `D2_STEP9_1_ENTERPRISE_REFUND_HARDENING_REPORT.md` | This report |

---

## 6. Security Model Implemented

```
POST /api/payments/refund (JWT required)
    ↓
reject client completion fields (status, success, refunded, provider_status, …)
    ↓
resolve payment by payment_id OR transaction_id AND req.user.id (ownership)
    ↓
validate payment.status === 'completed' (refundable)
    ↓
validate refund amount ≤ remaining refundable amount
    ↓
INSERT refunds (status = 'pending') — or reuse existing pending row
    ↓
provider.refundPayment({ providerTransactionId, amount, reason })
    ↓
provider failed → refunds.status = 'failed', NO wallet/payment mutation
provider pending → refunds stays pending, NO settlement
provider confirmed → atomic settlement (once)
    ↓
refunds.status = 'completed' WHERE status = 'pending'
payment_transactions.status = 'refunded' WHEN fully refunded
wallet credit once (reference = REFUND-{refundId})
```

**Initial request never produces a completed refund unless the provider confirms success in the same call.**

---

## 7. Provider Confirmation Behavior

- Reuses existing `createPaymentProvider()` → `providerInstance.refundPayment()`
- Confirmed statuses: `succeeded`, `completed`, `COMPLETED`, `00` (`isProviderRefundConfirmed`)
- Failed statuses: same set as payment verify (`failed`, `cancelled`, etc.)
- Non-terminal (e.g. `pending`, `processing`) → refund row stays `pending`, HTTP **202**
- Provider exception → refund row marked `failed`, HTTP **402**
- Mock Stripe/PayPal providers in test return `succeeded` / `COMPLETED` — same code path as production

---

## 8. Ownership Model

- `userId` **required** from authenticated context (`req.user.id`)
- Payment loaded with `WHERE user_id = ?` — cross-user returns **404** (no leak)
- Client `user_id` / `userId` / `account_id` / `owner_id` in body → **403** if mismatched with JWT
- Admin override not added (follows existing enterprise pattern)

---

## 9. Refund Amount Model

- Authoritative payment amount from `payment_transactions.amount`
- Optional partial refund via `amount` parameter
- Enforced: `sum(completed refunds) + requested ≤ payment.amount`
- Rejects: `amount ≤ 0`, `amount > payment.amount`, over-refund after partial
- Full refund sets `payment_transactions.status = 'refunded'`
- Partial refund leaves payment `completed` until cumulative refunds reach full amount

---

## 10. Idempotency / Concurrency Model

| Guard | Mechanism |
|-------|-----------|
| Refund completion | `UPDATE refunds SET status='completed' WHERE id=? AND status='pending'` |
| Payment terminal | `UPDATE payment_transactions SET status='refunded' WHERE id=? AND status='completed'` |
| Wallet credit | Single row keyed by `reference = REFUND-{refundId}` |
| Repeat call on refunded payment | Returns `already_refunded: true`, no duplicate credit |
| Concurrent calls | SQLite transaction in `settleEnterpriseRefund()` — one completion, one wallet credit |
| Failed refund retry | New pending refund row on subsequent call (failed row not reused) |

---

## 11. Wallet / Ledger Effects

- **Initiation:** no wallet mutation
- **Provider pending/failed:** no wallet mutation
- **Settlement only:** `wallets.balance += refundAmount` + `wallet_transactions` insert
- Idempotent reference: `REFUND-{refundId}`
- No ledger/revenue share changes in enterprise refund path (unchanged)

---

## 12. Tests Added

**`test/d2-step9-1-enterprise-refund-tests.js`** — **18/18 PASS**

| # | Test |
|---|------|
| 1 | Unauthenticated refund rejected |
| 2 | Authenticated owner completes refund via provider |
| 3 | Cross-user refund rejected |
| 4 | Client user_id cannot override ownership |
| 5 | Client status cannot force completion |
| 6 | Refund starts pending when provider non-terminal |
| 7 | Provider success completes refund |
| 8 | Provider pending leaves refund pending |
| 9 | Provider failure does not complete refund |
| 10 | Unknown payment cannot create completed refund |
| 11 | Already refunded → already_refunded |
| 12 | Failed refund can retry with new provider success |
| 13 | Duplicate verification idempotent |
| 14 | Concurrent verification → one completion |
| 15 | Wallet credit exactly once |
| 16 | Refund amount cannot exceed refundable amount |
| 17 | Negative/invalid amount rejected |
| 18 | D2 Step 3 verify-on-refunded still blocked |

All tests assert **database state** (payment status, refund status, wallet balance, wallet_transaction count).

---

## 13. Full Regression Results

| Suite | Result |
|-------|--------|
| `d2-step9-1-enterprise-refund-tests.js` | **18/18** |
| `d2-step8-route-consolidation-tests.js` | **30/30** |
| `d2-step7-subscription-frontend-tests.js` | **18/18** |
| `d2-step6-marketplace-payment-tests.js` | **39/39** |
| `d2-step5-commerce-invoice-payment-tests.js` | **39/39** |
| `d2-step4-legacy-financial-payment-tests.js` | **33/33** |
| `d2-step3-enterprise-payment-tests.js` | **22/22** |
| `d2-step2-billing-auth-tests.js` | **18/18** |
| `d2-step1-renewal-bypass-tests.js` | **10/10** |
| `subscription-payment-flow-tests.js` | **44/44** |
| `payment-integration-tests.js` | **69/69** |
| `subscription-tests.js` | **11/11** |
| `run-tests.js` | **56/56** |
| `payment-financial-platform.test.js` | **16/16** |
| `commerce-platform-tests.js` | **560/560** |

**No existing tests modified. No regressions.**

---

## 14. Files Not Modified

- `src/payments/subscription-checkout.js` (D1 frozen)
- `src/payments/webhook-handler.js` (D1 frozen)
- `src/modules/payment/payment-helpers.js` (D1 frozen)
- `payment-service.js` (D1 paths frozen — D1 refund ordering deferred to later step)
- Provider implementation files
- D2 Steps 1–8 logic
- Database schema / migrations
- All other Step 9 sub-step targets (PF webhook, payment-job, expiration engine, wallet schema, etc.)

---

## 15. Remaining Step 9 Risks (Not Addressed in 9.1)

| Severity | Item | Step |
|----------|------|------|
| CRITICAL | `payment-financial-platform.js` unsigned webhook settlement | 9.2 |
| HIGH | `payment-job.js` direct refund/process mutations | 9.3 |
| HIGH | `subscription-expiration-engine.js` not wired in server.js | 9.4 |
| HIGH | D1 `payment-service.refundPayment()` DB-before-provider | 9.10 (deferred) |
| MEDIUM | `wallet-routes.js` withdraw column drift | 9.5 |
| MEDIUM | `user_subscriptions` vs `subscriptions` cancel drift | 9.6 |
| MEDIUM | `processRecurringBilling()` schedule without settlement | 9.7 |
| MEDIUM | `monetization-engine.refund()` no provider | 9.8 |

---

## 16. Final Status

Enterprise refund path now requires provider confirmation before any wallet credit or payment terminal transition. Ownership is enforced via JWT. Refunds are idempotent and concurrency-safe at the database layer.

**D2 STEP 9.1 — COMPLETE**

**D2 STEP 9.2 — NOT STARTED**
