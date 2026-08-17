# D2 Step 9.7 — Recurring Billing & Renewal Scheduling Hardening Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–8 | COMPLETE and FROZEN |
| D2 Steps 9.1–9.6 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.6) | **514/514 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Discovery Findings

Repository-wide audit identified multiple recurring/renewal paths. The primary vulnerability was **`enterprise-payment-service.processRecurringBilling()`**, which created pending enterprise payments but **immediately advanced `recurring_billing.next_billing_date`** without provider confirmation or subscription settlement.

Canonical D1 renewal (`initiateRenewal` → `confirmFromProvider`) was already safe but not used by scheduled recurring jobs.

## 3. Recurring Billing Paths Inspected

| Path | Location | Classification |
|------|----------|----------------|
| `initiateRenewal()` / `confirmFromProvider()` | `subscription-checkout.js` (FROZEN) | **A** — provider-confirmed canonical |
| `POST /api/billing/renew` | `billing-api.js` | **A** — calls `initiateRenewal()` |
| `POST /api/subscriptions/renew` | `subscription-routes.js` | **A** — calls `initiateRenewal()` |
| `POST /api/billing/process-renewals` | `payment-financial-platform.js` | **F** — 410 LEGACY_RENEWAL_DISABLED |
| `processRenewal()` / `runRenewalJob()` | `subscription-billing.js` | **F** — throws disabled (Step 8) |
| `processDueRenewals()` events | `monetization-engine.js` | **B** — audit/event only, no financial mutation |
| `POST /billing/renewals/process` | `monetization-engine.js` | **A** (after fix) — calls scheduler |
| `processRecurringBilling()` (old) | `enterprise-payment-service.js` | **C** — advanced `next_billing_date` on pending payment |
| `POST /api/recurring-billing/process` | `billing-routes.js` | **C→A** (after fix) — uses hardened scheduler |
| `subscription-expiration-engine.js` | expiration cron | **B** — canonical expire only (Step 9.4) |
| `infrastructure/jobs/*` | payment-job etc. | **D/F** — no recurring renewal mutations |
| `server.js` cron | backup/analytics/expiration | **B/D** — no recurring billing cron (none added) |

## 4. Classification Summary (A–G)

| Class | Count | Action |
|-------|-------|--------|
| A — Provider-confirmed canonical | 5 | Preserved |
| B — Safe scheduling/read-only | 3 | Preserved |
| C — Unsafe financial mutation | 1 | **Hardened/disabled** |
| D — Read-only | 2 | Unchanged |
| E — Test fixtures | — | Unchanged |
| F — Intentionally disabled | 3 | Unchanged |
| G — Unresolved | 0 | — |

## 5. Exact Vulnerabilities Found

### V-1: `processRecurringBilling()` premature schedule advance (HIGH)

**Before:** For each due `recurring_billing` row, created pending `payment_transactions` via `createPayment()` then immediately:

```sql
UPDATE recurring_billing SET next_billing_date = ? WHERE id = ?
```

**Impact:** Billing schedule advanced as if payment succeeded; no link to canonical subscription renewal or provider confirmation.

### V-2: No idempotency on recurring job (MEDIUM)

Repeated job runs could create multiple pending enterprise payments for the same billing period.

**Note:** Did not extend `subscriptions.end_date` directly, but schedule drift could cause operational confusion and duplicate charge attempts.

## 6. Exact Files Modified

| File | Change |
|------|--------|
| `src/payments/recurring-billing-scheduler.js` | **NEW** — hardened scheduler |
| `enterprise-payment-service.js` | Disabled sync `processRecurringBilling()`; added `processRecurringBillingAsync()` |
| `src/modules/payment/billing-routes.js` | Route uses scheduler |
| `monetization-engine.js` | Admin renewals route uses scheduler |
| `test/d2-step9-7-recurring-billing-hardening-tests.js` | **NEW** — 30 tests |
| `D2_STEP9_7_RECURRING_BILLING_HARDENING_REPORT.md` | **NEW** — this report |

## 7. Exact Functions Modified

| Function | Module | Change |
|----------|--------|--------|
| `processRecurringBilling()` | enterprise-payment-service | Throws disabled (Step 9.7) |
| `processRecurringBillingAsync()` | enterprise-payment-service | **NEW** — delegates to scheduler |
| `POST /recurring-billing/process` handler | billing-routes | Uses `processDueRecurringBillings()` |
| `POST /billing/renewals/process` handler | monetization-engine | Uses `processDueSubscriptionRenewals()` |

## 8. Exact Routes Modified

| Route | Change |
|-------|--------|
| `POST /api/recurring-billing/process` | Now async canonical scheduler |
| `POST /billing/renewals/process` | Now initiates pending renewals via scheduler |

**Not modified:** `/api/billing/renew`, `/api/subscriptions/renew`, `/api/billing/process-renewals` (410)

## 9. Before/After Payment Lifecycle

| Stage | Before | After |
|-------|--------|-------|
| Due recurring billing detected | Create pending enterprise payment + advance date | Initiate canonical pending renewal OR settle if already confirmed |
| Provider pending | Schedule already advanced | Schedule unchanged |
| Provider confirmed | No automatic schedule sync | `settleRecurringBillingIfPaymentConfirmed()` advances `next_billing_date` |
| Subscription end_date | Not extended by recurring job (unchanged) | Extended only via `confirmFromProvider()` |

## 10. Provider Confirmation Behavior

- Scheduler calls **`initiateRenewal()`** only (pending payment + invoice)
- Settlement reads **`payment_status = 'completed'`** before advancing `next_billing_date`
- Non-confirmed provider states (`pending`, `processing`, `requires_action`, `failed`, unavailable) leave subscription and schedule unchanged (tests 9–13)
- Production guard: `assertProductionProviderReady()` before scheduled initiation

## 11. Idempotency / Concurrency

| Mechanism | Behavior |
|-----------|----------|
| Pending renewal guard | Skips initiation if pending payment exists for subscription |
| `settleRecurringBillingIfPaymentConfirmed` | Updates `next_billing_date` only when `next_billing_date <= now` |
| `confirmFromProvider` transaction | Single winner on concurrent confirmation (test 18) |
| Repeated job run | Second run returns `pending_renewal_exists` (test 17) |
| Already confirmed | `already_confirmed: true`, no double extension (test 19) |

## 12. next_billing_date Behavior

- **Does not advance** on renewal initiation (test 15)
- **Advances only** after completed canonical payment + explicit settlement (test 16)
- Guarded UPDATE: `WHERE status = 'active' AND datetime(next_billing_date) <= datetime('now')`

## 13. Authentication / Ownership Behavior

- Scheduled renewals use DB `billing.user_id` / `subscription.user_id` — not client input
- `initiateRenewal()` enforces subscription ownership (tests 5–7)
- Client completion fields rejected via `assertNoClientCompletionInjection()` (test 4)

## 14. Production Provider Guard Behavior

- `initiateScheduledRenewal()` calls `assertProductionProviderReady()` from D2 Step 6
- In production without credentials, scheduled initiation fails closed
- Test/dev mock mode allowed when `NODE_ENV !== production`

## 15. New Test Count

`test/d2-step9-7-recurring-billing-hardening-tests.js` — **30/30 PASS**

## 16. Full Regression Results

| Suite | Result |
|-------|--------|
| d2-step9-7-recurring-billing-hardening-tests.js | **30/30 PASS** |
| d2-step9-6 through d2-step1 (all prior D2 suites) | **ALL PASS** |
| subscription-payment-flow-tests.js | **44/44 PASS** |
| payment-integration-tests.js | **PASS** |
| subscription-tests.js | **56/56 PASS** |
| run-tests.js | **69/69 PASS** |
| payment-financial-platform.test.js | **11/11 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

**D2 security aggregate (Steps 1–9.7): 544/544 PASS** (514 + 30)

## 17. Remaining Risks

| Risk | Status |
|------|--------|
| No server.js cron for recurring billing | Manual/admin trigger only — document if cron desired later (OUT OF SCOPE 9.8+) |
| `recurring_billing.amount` still client-supplied on create route | Pre-existing — OUT OF SCOPE |
| Enterprise `createPayment()` path orphaned for recurring | Disabled; canonical `payments` table used via initiateRenewal |
| `_retryRenewal` setTimeout in subscription-billing | Still calls disabled `processRenewal()` — harmless (F) |
| Auto-settlement requires explicit `settleRecurringBillingIfPaymentConfirmed` call after confirmation | Admin job re-run or settlement pass handles this |

## 18. Files NOT Modified

- `src/payments/subscription-checkout.js` (FROZEN)
- `src/payments/webhook-handler.js` (FROZEN)
- `payment-service.js` D1 verify paths (FROZEN)
- Provider implementations
- Enterprise refund logic (Step 9.1)
- PF webhook logic (Step 9.2)
- `infrastructure/jobs/payment-job.js` (Step 9.3)
- `subscription-expiration-engine.js` / server.js expiration wiring (Step 9.4)
- Wallet withdrawal logic (Step 9.5)
- Subscription authority alignment (Step 9.6)
- Database schema/migrations
- Previous D2 security test suites

## 19. D1 Compatibility

- Checkout and renewal confirmation flows unchanged
- All renewal entitlement extension still via `confirmFromProvider()`
- No automatic paid renewal without provider confirmation

## 20. D2 Steps 1–9.6 Compatibility

All prior regression suites pass without modification.

## 21. Final Status

**D2 STEP 9.7 — COMPLETE**

Recurring billing and renewal scheduling now follow the canonical provider-gated flow. The unsafe `next_billing_date` advance on pending payment has been eliminated.

**D2 STEP 9.8 — NOT STARTED**
