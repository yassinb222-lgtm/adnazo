# D2 Step 9.4 — Subscription Expiration Engine Wiring Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–8 | COMPLETE and FROZEN |
| D2 Steps 9.1–9.3 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.3) | **456/456 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Discovery Findings

- `subscription-expiration-engine.js` already implemented idempotent expiration logic against the canonical **`subscriptions`** table.
- The module previously called `node-cron` **at load time** (`cron.schedule('30 0 * * *', ...)`) but was **never `require()`'d from `server.js`**, so the job never ran in the live application.
- No references to `user_subscriptions` in the expiration engine.
- No payment completion, renewal, or `end_date` extension logic in the engine.
- Project scheduling convention: pass the shared `cron` instance from `server.js` into job modules via `register*Job(cron)` (see `src/analytics/analytics-jobs.js`).

## 3. Existing Expiration Behavior

`processExpiredSubscriptions()`:

1. Selects rows from **`subscriptions`** where `status = 'active'`, `end_date IS NOT NULL`, and `end_date < now`.
2. Atomically updates each row: `SET status = 'expired'` with guard `WHERE id = ? AND status = 'active'`.
3. If a **Free** plan exists and the user has no active free subscription, inserts one active free subscription (`end_date = NULL`).
4. Writes a `system_logs` entry and sends a `subscription_expired` notification.
5. Returns `{ checked, expired }`.

Does **not** touch `payments`, `user_subscriptions`, provider confirmation, or renewal flows.

## 4. Scheduler Architecture

| Component | Schedule | Registration |
|-----------|----------|--------------|
| Backup orchestrator | `0 2 * * *` | Inline in `server.js` |
| Analytics jobs | hourly/daily/weekly/monthly | `analyticsJobs.registerCronJobs(cron)` |
| **Subscription expiration (new)** | `30 0 * * *` (daily 00:30) | `subscriptionExpirationEngine.registerSubscriptionExpirationJob(cron)` |

Single `node-cron` instance created in `server.js` (line ~191). No second cron framework introduced.

## 5. Exact Wiring Change

**`subscription-expiration-engine.js`**

- Removed load-time `cron.schedule(...)`.
- Added `registerSubscriptionExpirationJob(cron)` with duplicate-registration guard.
- Added `isSubscriptionExpirationJobRegistered()` and exported `CRON_SCHEDULE`.
- Cron callback wraps `processExpiredSubscriptions()` in `.catch()` so failures log and do not propagate.

**`server.js`**

```javascript
const subscriptionExpirationEngine = require('./subscription-expiration-engine');
subscriptionExpirationEngine.registerSubscriptionExpirationJob(cron);
```

Registered immediately after analytics jobs, alongside existing cron initialization.

## 6. Expiration Lifecycle Before/After

| Stage | Before Step 9.4 | After Step 9.4 |
|-------|-------------------|----------------|
| Engine logic | Present, untested in prod path | Unchanged |
| Scheduler | Never started (module not loaded) | Daily 00:30 via shared cron |
| Expired paid subs | Could remain `active` indefinitely | Marked `expired`, free plan inserted when applicable |
| Renewed subs | N/A (job not running) | Protected by canonical `end_date` at run time |

## 7. Idempotency

- Status transition guarded: `UPDATE ... WHERE id = ? AND status = 'active'`.
- Free-plan insert guarded: only when no existing `active` free subscription for user.
- Re-running expiration on already-expired rows produces `expired: 0` for those rows.
- Verified by tests 3, 5, 9, 10.

## 8. Concurrency Protection

- SQLite `UPDATE ... WHERE status = 'active'` ensures only one concurrent worker wins per subscription.
- Free-plan insert checks for existing active free row before insert.
- Verified by test 11 (parallel `processExpiredSubscriptions()` calls).

## 9. Free-Plan Behavior

- Preserved existing engine behavior: expired paid users receive an active **Free** plan subscription if none exists.
- Free subscription has `end_date = NULL` (not treated as paid).
- No payment rows created during downgrade.
- Verified by tests 7, 8, 9.

## 10. Error Handling

- Cron callback: `.catch((err) => console.error('[Subscription Expiration] Job failed:', err.message))`.
- Failure does not crash the process or disable other cron jobs.
- Verified by test 13.

## 11. Files Modified

| File | Change |
|------|--------|
| `subscription-expiration-engine.js` | Export registration API; remove load-time cron; add error logging |
| `server.js` | Require engine and register expiration job |
| `test/d2-step9-4-subscription-expiration-tests.js` | **New** — 18 tests |
| `D2_STEP9_4_SUBSCRIPTION_EXPIRATION_WIRING_REPORT.md` | **New** — this report |

## 12. Files Not Modified

- `src/payments/subscription-checkout.js`
- `src/payments/webhook-handler.js`
- Provider implementations
- `infrastructure/jobs/payment-job.js`
- Enterprise refund logic (Step 9.1)
- PF webhook logic (Step 9.2)
- Database schema
- Graceful shutdown handlers in `server.js`

## 13. New Tests

`test/d2-step9-4-subscription-expiration-tests.js` — **18/18 PASS**

| # | Coverage |
|---|----------|
| 1–5 | Expiration lifecycle, no reactivation, no `end_date` extension |
| 6 | Renewed subscription not downgraded |
| 7–8 | Free downgrade, no fake payments |
| 9–11 | Idempotency, concurrency |
| 12 | No state creation for missing subscriptions |
| 13–15 | Scheduler error handling, server wiring, no duplicate registration |
| 16–17 | D1 checkout and D2 Steps 1–9.3 regression guards |
| 18 | Static audit — no unsafe mutations |

## 14. Full Regression Results

| Suite | Result |
|-------|--------|
| d2-step9-4-subscription-expiration-tests.js | **18/18 PASS** |
| d2-step9-3-payment-job-hardening-tests.js | **15/15 PASS** |
| d2-step9-2-pf-webhook-security-tests.js | **18/18 PASS** |
| d2-step9-1-enterprise-refund-tests.js | **18/18 PASS** |
| d2-step8-route-consolidation-tests.js | **30/30 PASS** |
| d2-step7-subscription-frontend-tests.js | **18/18 PASS** |
| d2-step6-marketplace-payment-tests.js | **39/39 PASS** |
| d2-step5-commerce-invoice-payment-tests.js | **39/39 PASS** |
| d2-step4-legacy-financial-payment-tests.js | **33/33 PASS** |
| d2-step3-enterprise-payment-tests.js | **22/22 PASS** |
| d2-step2-billing-auth-tests.js | **18/18 PASS** |
| d2-step1-renewal-bypass-tests.js | **10/10 PASS** |
| subscription-payment-flow-tests.js | **44/44 PASS** |
| payment-integration-tests.js | **PASS** |
| subscription-tests.js | **56/56 PASS** |
| run-tests.js | **69/69 PASS** |
| payment-financial-platform.test.js | **11/11 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

**D2 security aggregate (Steps 1–9.4): 474/474 PASS** (456 + 18)

## 15. Static Security Audit

Expiration engine source confirms:

- No `end_date` extension expressions
- No `payment_status = 'completed'` mutations
- No `INSERT INTO payments`
- No `user_subscriptions` references
- Guarded `WHERE id = ? AND status = 'active'` on expiration update
- Registration via `registerSubscriptionExpirationJob` only (no duplicate load-time cron)

## 16. Remaining Risks

| Risk | Notes |
|------|-------|
| Legacy `user_subscriptions` table | Expiration engine does not touch it; dual-authority risk remains for Step 9.6 |
| Cron task stop on shutdown | Not implemented (consistent with analytics/backup jobs); process exit ends cron |
| Notification on re-run | Only sent when `UPDATE` changes a row (`changes > 0`) |
| Daily granularity | Subscriptions expire at most once daily at 00:30; acceptable per existing engine design |

## 17. D1 Compatibility

- `subscription-checkout.js` unchanged.
- Provider-confirmed renewal (`confirmFromProvider`) still extends `end_date`; expiration respects current DB state.
- No automatic paid renewal introduced.

## 18. D2 Steps 1–9.3 Compatibility

- Payment job hardening (9.3), PF webhook hardening (9.2), and enterprise refund hardening (9.1) unchanged.
- All prior D2 regression suites pass without modification.

## 19. Final Status

**D2 STEP 9.4 — COMPLETE**

Subscription expiration is now registered on the application's shared `node-cron` scheduler and runs daily at 00:30. Expiration remains idempotent, renewal-safe, and limited to canonical `subscriptions` status transitions plus optional free-plan downgrade.

**D2 STEP 9.5 — NOT STARTED**
