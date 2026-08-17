# D2 Step 9.3 — Payment Job Hardening Report

**Date:** 2026-08-16  
**Scope:** D2 Step 9.3 only — background payment job mutation hardening

---

## 1. Baseline

Before Step 9.3:

| Metric | Result |
|--------|--------|
| D2 security aggregate (through Step 9.2) | **441/441 PASS** |
| Commerce platform | **560/560 PASS** |
| All 16 prior regression suites | **PASS** |

After Step 9.3:

| Metric | Result |
|--------|--------|
| D2 Step 9.3 payment job suite | **15/15 PASS** |
| D2 security aggregate | **456/456 PASS** (441 + 15) |
| Commerce platform | **560/560 PASS** |
| All 16 prior regression suites | **PASS** |

---

## 2. Discovery Findings

**File:** `infrastructure/jobs/payment-job.js`  
**Caller:** `infrastructure/queue.js` → `payments: require("./jobs/payment-job")`

| Action | Before Step 9.3 | Classification |
|--------|-----------------|----------------|
| `verify` | Delegated to `paymentService.verifyPayment()` / `enterprisePaymentService.verifyPayment()` | **A** — provider-confirmed |
| `process` | Direct `UPDATE payments SET payment_status='processing'` (no pending guard) | **B/C** — non-terminal but unguarded |
| `refund` | Direct `UPDATE payments SET payment_status='refunded'` | **C** — unsafe direct settlement |

No wallet, invoice, or ledger mutations existed in the job file itself. Enterprise verify incorrectly required `userId` in job payload instead of always using DB ownership.

---

## 3. Exact Vulnerable Mutations (Before)

```sql
-- process action (unguarded initiation)
UPDATE payments SET payment_status = 'processing' WHERE id = $1

-- refund action (CRITICAL — no provider)
UPDATE payments SET payment_status = 'refunded' WHERE id = $1
```

These allowed a background worker to mark payments refunded without any provider confirmation.

---

## 4. Exact Fix

Replaced direct terminal SQL with hardened service delegation:

| Action | After Step 9.3 |
|--------|----------------|
| `process` | Canonical: `UPDATE ... WHERE payment_status='pending'` only (non-terminal `processing`). Enterprise: no mutation — returns message to use `verify`. |
| `refund` | Canonical: `paymentService.refundPayment()` (existing D1 abstraction). Enterprise: `enterprisePaymentService.refundPayment()` (D2 Step 9.1 hardened). |
| `verify` | Always uses `payment.user_id` / `enterprise.user_id` from DB — job payload `userId` ignored for authorization. |

Added `assertNoJobCompletionInjection()` to reject job payloads containing `status`, `success`, `completed`, `refunded`, etc.

---

## 5. Provider-Confirmation Flow

```
Job action
    ↓
assertNoJobCompletionInjection(payload)
    ↓
load payment from DB (canonical payments OR enterprise payment_transactions)
    ↓
verify → paymentService.verifyPayment / enterprisePaymentService.verifyPayment
refund → paymentService.refundPayment / enterprisePaymentService.refundPayment
process → non-terminal only (processing from pending OR no-op enterprise)
    ↓
Provider abstraction confirms/denies
    ↓
Existing service-layer atomic settlement (unchanged)
```

Background execution is **not** treated as proof of payment.

---

## 6. Payment Lifecycle Before/After

### Before
- `process`: could set `processing` on any payment id
- `refund`: **immediate `refunded`** without provider
- `verify`: correct (provider-gated)

### After
- `process`: pending → processing only (canonical); enterprise unchanged pending
- `refund`: pending refund → provider → completed/refunded (enterprise); canonical via `paymentService.refundPayment`
- `verify`: unchanged semantics, improved ownership (DB-sourced user_id)

---

## 7. Refund Lifecycle Before/After

### Before
```sql
UPDATE payments SET payment_status = 'refunded'  -- instant, no provider
```

### After (enterprise path — primary job refund target for Step 9.3 tests)
```
refundPayment() → pending refund row → provider.refundPayment()
→ provider confirmed → atomic settlement → wallet credit once
```

Matches D2 Step 9.1 hardened lifecycle exactly.

---

## 8. Idempotency / Concurrency Protections

Inherited from hardened services (not reimplemented in job):

- **Verify:** `WHERE payment_status='pending'` guards in `paymentService` / `enterprisePaymentService`
- **Refund:** `UPDATE refunds SET status='completed' WHERE status='pending'` + wallet reference `REFUND-{id}`
- **Concurrent workers:** SQLite transaction boundaries in enterprise settlement; canonical verify idempotent via service layer
- **Job payload:** cannot inject terminal states

---

## 9. Files Modified

| File | Change |
|------|--------|
| `infrastructure/jobs/payment-job.js` | Full hardening — service delegation, injection guards, ownership from DB |

---

## 10. Files Not Modified

- `src/payments/subscription-checkout.js` (D1 frozen)
- `src/payments/webhook-handler.js` (D1 frozen)
- `payment-service.js` (D1 frozen — job calls existing API)
- `enterprise-payment-service.js` (Step 9.1 frozen — job calls existing API)
- Provider implementations
- D2 Step 9.2 webhook logic
- Database schema / migrations
- Existing test files

---

## 11. New Tests

**`test/d2-step9-3-payment-job-hardening-tests.js`** — **15/15 PASS**

| # | Coverage |
|---|----------|
| 1 | Job payload completion injection rejected |
| 2 | Process action non-terminal for enterprise |
| 3 | Pending stays pending without provider |
| 4 | Provider success completes once |
| 5 | Provider failure → failed, not completed |
| 6 | Unknown payment → no DB settlement |
| 7 | DB ownership used (not job userId) |
| 8 | Refund pending without provider confirmation |
| 9 | Confirmed refund via job |
| 10 | Wallet credit exactly once |
| 11 | Concurrent verify → one completion |
| 12 | Step 9.1 refund smoke |
| 13 | Step 9.2 webhook smoke |
| 14 | Static audit — no terminal SQL in job |
| 15 | Canonical process: pending → processing only |

All financial assertions use direct SQLite state.

---

## 12. Full Regression Results

| Suite | Result |
|-------|--------|
| `d2-step9-3-payment-job-hardening-tests.js` | **15/15** |
| `d2-step9-2-pf-webhook-security-tests.js` | **18/18** |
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

## 13. Static Security Audit

`infrastructure/jobs/payment-job.js` after Step 9.3:

| Pattern | Present? |
|---------|----------|
| `payment_status = 'completed'` | **NO** |
| `payment_status = 'refunded'` | **NO** |
| `SET status = 'refunded'` | **NO** |
| `paymentService.verifyPayment` | **YES** |
| `enterprisePaymentService.refundPayment` | **YES** |
| `assertNoJobCompletionInjection` | **YES** |
| Direct wallet credit | **NO** |

---

## 14. Remaining Risks (Not Step 9.3)

| Step | Risk |
|------|------|
| 9.4 | Subscription expiration engine not wired |
| 9.5 | Wallet withdraw SQL column drift |
| 9.6 | Dual subscription table cancel drift |
| 9.7 | Recurring billing schedule without settlement |
| 9.8 | Monetization refund/boost without provider |
| 9.9 | billing-api shadow routes |
| 9.10 | D1 `paymentService.refundPayment()` DB-before-provider ordering (canonical table refunds via job still use frozen D1 path) |

---

## 15. D1 Compatibility

- `verify` action continues to use `paymentService.verifyPayment()` → `confirmFromProvider()` for subscription payments
- No changes to D1 checkout, webhook, or verify settlement logic
- Canonical `refund` job action delegates to existing `paymentService.refundPayment()` without modifying it

---

## 16. D2 Steps 1–9.2 Compatibility

- Step 9.1 enterprise refund lifecycle used by job `refund` action — **unchanged**
- Step 9.2 PF webhook hardening — **unchanged** (smoke verified)
- Steps 3/8 existing job verify tests — **still pass**

---

## 17. Final Status

Background payment jobs can no longer directly declare payments refunded or completed. All terminal financial transitions route through existing provider-gated service abstractions. Job payloads cannot inject completion state. Ownership is sourced from persisted payment records.

**D2 STEP 9.3 — COMPLETE**

**D2 STEP 9.4 — NOT STARTED**
