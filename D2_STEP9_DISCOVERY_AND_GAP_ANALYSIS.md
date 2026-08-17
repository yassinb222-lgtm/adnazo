# D2 Step 9 — Discovery & Gap Analysis

**Date:** 2026-08-16  
**Scope:** Discovery only — no production code changes, no test changes, no migrations, no implementation  
**Baseline verified this session:** All **14 suites PASS** (security aggregate **405/405**, commerce **560/560**)

---

## 1. Executive Summary

D1 and D2 Steps 1–8 successfully closed the highest-risk payment bypasses: programmatic renewal extension, client-controlled completion flags, unsigned subscription activation, and parallel checkout paths. The canonical paid lifecycle (`initiateCheckout` / `initiateRenewal` → provider verify → `confirmFromProvider`) is enforced for subscriptions, commerce orders, invoices, marketplace orders, and legacy monetization billing.

**D2 Step 9 should focus on residual parallel subsystems** that were intentionally left intact during Steps 1–8 but still contain financial mutations without provider confirmation, schema drift between dual subscription/wallet tables, unwired operational jobs, and route shadowing that increases maintenance and attack surface.

### Top findings (by severity)

| Severity | Finding | Location |
|----------|---------|----------|
| **CRITICAL** | Enterprise `refundPayment()` / `processRefund()` mark refunds complete and credit wallets **without provider refund** | `enterprise-payment-service.js`, `POST /api/payments/refund` |
| **CRITICAL** | `payment-financial-platform.js` `POST /api/payments/webhook` completes payments from **unsigned JSON body** | Shadow `pf_payment_transactions` domain |
| **HIGH** | `payment-job.js` `process`/`refund` actions mutate `payments.payment_status` without provider | `infrastructure/jobs/payment-job.js` |
| **HIGH** | `subscription-expiration-engine.js` **not required/mounted** in `server.js` — expired subs may remain `active` | Operational gap |
| **HIGH** | `payment-service.refundPayment()` updates DB to `refunded` **before** provider call; no `WHERE payment_status='completed'` guard | Frozen D1 path — report only |
| **MEDIUM** | Dual subscription tables (`subscriptions` vs `user_subscriptions`) — cancel/write divergence | `subscription-monetization-service.js` |
| **MEDIUM** | `wallet-routes.js` withdraw INSERT uses column `type` but schema has `transaction_type` | SQL drift / broken audit trail |
| **MEDIUM** | `processRecurringBilling()` advances `next_billing_date` when creating **pending** payments only | `enterprise-payment-service.js` |
| **MEDIUM** | Stripe/PayPal mock auto-succeed in dev/test; production guarded by `provider-production-guard.js` | Acceptable with guard; document ops |
| **LOW** | Shadowed duplicate routes in `billing-api.js` (unreachable after `subscription-routes`) | Dead code |
| **INFORMATIONAL** | 14/14 test suites green; gaps in refund webhook concurrency and production-provider tests | Test audit |

**Recommended Step 9 theme:** *Close parallel financial mutation paths, wire expiration, fix schema drift on hot paths, add targeted regression tests — without modifying frozen D1 checkout/webhook core unless explicitly approved.*

---

## 2. Current Baseline

### D2 Steps 1–8 (frozen)

| Step | Status | Primary hardening |
|------|--------|-------------------|
| 1 | COMPLETE | `POST /api/billing/process-renewals` → 410 `LEGACY_RENEWAL_DISABLED` |
| 2 | COMPLETE | Billing API auth/ownership on financial reads |
| 3 | COMPLETE | Enterprise verify/deposit/invoice confirm paths |
| 4 | COMPLETE | `monetization-engine` legacy pay → initiate + confirm |
| 5 | COMPLETE | Commerce checkout + invoice verify |
| 6 | COMPLETE | Marketplace order pay verify + `marketplace_revenue_shares` |
| 7 | COMPLETE | `subscription.html` → canonical create/verify flow |
| 8 | COMPLETE | `subscription-billing.js` unsafe paths disabled; checkout consolidated |

### Test results (this discovery session)

| Suite | Result |
|-------|--------|
| `d2-step1-renewal-bypass-tests.js` | **10/10** |
| `d2-step2-billing-auth-tests.js` | **18/18** |
| `d2-step3-enterprise-payment-tests.js` | **22/22** |
| `d2-step4-legacy-financial-payment-tests.js` | **33/33** |
| `d2-step5-commerce-invoice-payment-tests.js` | **39/39** |
| `d2-step6-marketplace-payment-tests.js` | **39/39** |
| `d2-step7-subscription-frontend-tests.js` | **18/18** |
| `d2-step8-route-consolidation-tests.js` | **30/30** |
| `subscription-payment-flow-tests.js` | **44/44** |
| `payment-integration-tests.js` | **69/69** |
| `subscription-tests.js` | **11/11** |
| `run-tests.js` | **56/56** |
| `payment-financial-platform.test.js` | **16/16** |
| `commerce-platform-tests.js` | **560/560** |

**Security aggregate: 405/405 PASS**

---

## 3. Repository-Wide Financial Security Map

Classification: **A** = provider-confirmed secure · **B** = legitimate non-payment entitlement · **C** = unsafe financial mutation · **D** = read-only · **E** = test fixture · **F** = intentionally disabled · **G** = unresolved / requires review

### 3.1 Canonical D1 subscription lifecycle (FROZEN — secure)

| Path | Class | Auth | Provider | Idempotency | Tables |
|------|-------|------|----------|-------------|--------|
| `initiateCheckout()` | A-init | N/A (service) | Creates pending | N/A | `subscriptions`, `payments`, `invoices` |
| `initiateRenewal()` | A-init | N/A | Creates pending | N/A | same |
| `activateFreePlan()` | B | N/A | N/A (free) | partial | `subscriptions` |
| `confirmFromProvider()` | A | via callers | Required | `WHERE payment_status='pending'` | `subscriptions`, `payments`, `invoices` |
| `POST /api/payments/verify` → `payment-service.verifyPayment` | A | JWT + ownership | Required | terminal guards | `payments` |
| `POST /api/payments/webhook/{stripe,paypal,cmi}` → `webhook-handler.js` | A | signature | Required | `webhook_events.event_id` | `payments`, `subscriptions` |
| `POST /api/subscriptions/create` | A-init | JWT | pending | N/A | via checkout |
| `POST /api/subscriptions/renew` | A-init | JWT + ownership | pending | N/A | via checkout |

### 3.2 Commerce & invoice (D2 Step 5 — secure)

| Path | Class | Route | Auth | Provider | Idempotency |
|------|-------|-------|------|----------|-------------|
| `initiateCommercePayment()` | A-init | order checkout | JWT | pending | server amount |
| `confirmCommercePayment()` | A | `POST /orders/:id/pay/verify` | JWT + owner | verify | `payment_status='pending'` |
| `initiateInvoicePayment()` | A-init | `POST /invoices/:id/pay` | JWT + owner | pending | invoice amount |
| `confirmInvoicePayment()` | A | `POST /invoices/:id/pay/verify` | JWT + owner | verify | `status != 'paid'` |

### 3.3 Marketplace (D2 Step 6 — secure)

| Path | Class | Route | Auth | Provider | Idempotency |
|------|-------|-------|------|----------|-------------|
| `initiateMarketplaceOrder()` | A-init | `POST /api/orders` (marketplace router, shadowed) | JWT | pending | catalog-derived amount |
| `confirmMarketplaceOrderPayment()` | A | `POST /api/orders/:id/pay/verify` | JWT + owner | verify | order pending + payment pending |
| Revenue share insert | A | service | N/A | after verify | `marketplace_revenue_shares` count guard |

**Note:** Commerce `order-routes` (registered **after** marketplace in `server.js` line 342 vs 326) wins for `POST /api/orders` — marketplace create is **unreachable via HTTP** unless commerce route fails. Marketplace pay/verify on existing orders remains reachable.

### 3.4 Legacy monetization billing (D2 Step 4 — secure verify path)

| Path | Class | Route | Auth | Provider |
|------|-------|-------|------|----------|
| `initiateLegacyPayment()` | A-init | `POST /api/billing/payments` | JWT | pending |
| `confirmLegacyPayment()` | A | `POST /api/billing/payments/verify` | JWT | verify |
| `subscribe()` direct | F | — | — | throws D1 |
| `processPayment()` direct | F | — | — | throws D2 Step 4 |
| `refund()` | **C** | `POST /api/billing/refunds` | JWT | **No provider** — inserts `refunds` row only |
| `POST /api/billing/boosts` | **C/G** | JWT | **No payment** — inserts `ad_boosts` with computed price |
| `processDueRenewals()` | B | `POST /api/billing/renewals/process` | admin | emits events only, no charge |

### 3.5 Enterprise / parallel domain (D2 Step 3 partial — gaps remain)

| Path | Class | Route/Caller | Auth | Client amount | Provider | Idempotency | Tables |
|------|-------|--------------|------|---------------|----------|-------------|--------|
| `createPayment()` | A-init | `POST /api/payments/create` | JWT | **client amount** (pending OK) | pending | N/A | `payment_transactions` |
| `verifyPayment()` | A | `POST /api/payments/verify` (fallback) | JWT + owner | N/A | required | `status='pending'` | `payment_transactions` |
| `depositFunds()` + `confirmDeposit()` | A | wallet deposit/verify | JWT | client amount | required on confirm | pending wallet txn | `wallets`, `wallet_transactions` |
| `payInvoice()` + `confirmInvoicePayment()` | A | enterprise invoice | JWT | server invoice amount | required | `status != 'paid'` | `enterprise_invoices` |
| `refundPayment()` | **C** | `POST /api/payments/refund` | JWT | N/A | **NONE** — DB refund + wallet credit | weak | `payment_transactions`, `wallets` |
| `processRefund()` | **C** | internal | N/A | N/A | **NONE** | weak | same |
| `processRecurringBilling()` | **G** | `POST /api/recurring-billing/process` | admin | server stored amount | creates pending only but **advances billing date** | no settlement guard | `recurring_billing`, `payment_transactions` |
| `createRecurringBilling()` | **G** | `POST /api/recurring-billing` | JWT | **client-supplied amount** | N/A | N/A | `recurring_billing` |
| `vendorPayout()` | B/G | `POST /api/vendor/payout` | JWT | client amount | internal wallet debit | balance check | `vendor_payouts`, `wallets` |
| `revenueShare()` | **G** | internal | N/A | param amount | no payment link | none | `revenue_shares` |
| `withdrawFunds()` | B | internal | N/A | server | balance guard | optimistic | `wallets` |

### 3.6 Payment financial platform (shadow `pf_*` domain)

| Path | Class | Route | Auth | Provider | Notes |
|------|-------|-------|------|----------|-------|
| `POST /api/payments/orchestrate` | A-init | JWT | pending | blocks client completion flags |
| `POST /api/payments/:gateway/verify` | A | JWT + owner | provider verify | `WHERE status='pending'` |
| `POST /api/payments/webhook` | **C** | **NONE** | **NONE** — trusts `event_type` + `payload.reference` | completes `pf_payment_transactions` |
| `POST /api/refunds` (pf router) | **C** | JWT | **NONE** — local status flip | shadowed by `refund-routes` at line 312 |
| `POST /api/billing/process-renewals` | F | 410 | disabled D2 Step 1 |
| In-memory gateways (`gateways.stripe.createPayment`) | E/G | dev sandbox | mock references |

### 3.7 Disabled legacy (Step 8)

| Path | Class | File |
|------|-------|------|
| `createSubscription()` | F | `subscription-billing.js` |
| `processRenewal()` | F | `subscription-billing.js` |
| `runRenewalJob()` | F | `subscription-billing.js` |
| `createOrder()` direct | F | `marketplace-service.js` |
| `processPayment()` commerce | F | `checkout-service.js` |

### 3.8 Background / expiration

| Path | Class | File | Notes |
|------|-------|------|-------|
| `processExpiredSubscriptions()` | B | `subscription-expiration-engine.js` | Idempotent `WHERE status='active'` — **not wired in server.js** |
| `payment-job process/refund` | **C** | `infrastructure/jobs/payment-job.js` | Direct SQL status updates |
| `payment-job verify` | A | delegates to `paymentService.verifyPayment` / enterprise verify | safe |

### 3.9 Wallet routes

| Path | Class | Route | Issue |
|------|-------|-------|-------|
| `POST /api/wallet/deposit` | A-init | JWT | enterprise pending |
| `POST /api/wallet/deposit/verify` | A | JWT | provider confirm |
| `POST /api/wallet/withdraw` | **G** | JWT | `secureWithdraw` OK but INSERT uses **`type` column** (schema: `transaction_type`) |
| `POST /api/wallet/transfer` | B | JWT | `secureTransfer` atomic |

### 3.10 Read-only (D — sample)

Billing history, plans, payment history GETs, finance dashboards, ledger validate, provider lists — authenticated or admin as implemented.

---

## 4. Provider Production-Readiness Audit

### Architecture

| Component | Role |
|-----------|------|
| `src/payments/payment-provider.js` | Factory; calls `assertProductionProviderReady` |
| `src/payments/provider-production-guard.js` | Blocks mock/missing creds when `NODE_ENV=production` unless `PAYMENT_ALLOW_MOCK=true` |
| `providers/stripe-provider.js` | Optional `@stripe/stripe-node` — **not in package.json** → mock in dev |
| `providers/paypal-provider.js` | Live API when creds valid; `_shouldUseLiveApi()` heuristic |
| `providers/cmi-provider.js` | Regional; mock fallback |
| `src/payments/webhook-handler.js` | D1 canonical — per-provider signature verification |

### Answers to audit questions

| # | Question | Finding |
|---|----------|---------|
| 1 | Can production run with mock provider? | **No** — guard throws `PROVIDER_NOT_CONFIGURED` / `PROVIDER_MOCK_DISABLED` when `NODE_ENV=production` and creds missing or Stripe SDK absent (unless `PAYMENT_ALLOW_MOCK=true`). |
| 2 | Can Stripe operate without Stripe SDK? | **No in production** (guard); **Yes in dev/test** — mock auto-succeeds verify. |
| 3 | Missing credentials silently degrade to mock? | **Dev/test: yes** (logged warn). **Production: no** — fail-closed via guard. |
| 4 | Provider webhooks cryptographically verified? | **D1 `/api/payments/webhook/*`: yes**. **`payment-financial-platform` `/api/payments/webhook`: no**. **`billing-api` `/api/billing/webhook`: rejects activation events (D1).** |
| 5 | Webhook events replay-safe? | **D1: yes** (`webhook_events` + in-memory cache). **PF platform webhook: partial** (`INSERT` log only, no event_id uniqueness). |
| 6 | Forged provider response complete payment? | **Canonical paths: no** (verify calls provider API or mock in test). **PF unsigned webhook: yes** — CRITICAL. |
| 7 | Provider transaction IDs validated? | Canonical verify uses stored reference; mock accepts any `pi_mock_*` in test. |
| 8 | Status mapping consistent? | Mostly via `isProviderConfirmed` / `isProviderFailed` helpers; enterprise uses `status` on `payment_transactions`, D1 uses `payment_status` on `payments`. |
| 9 | Unsupported providers fail-closed? | Factory throws `Unknown payment provider`; routes return 400. |
| 10 | `PAYMENT_ALLOW_MOCK` restricted? | Only explicit env override; should remain **unset in production** (ops checklist). |

### package.json

- **No** `stripe` or PayPal SDK packages — intentional optional deps with mock fallback.
- Do **not** add packages in Step 9 without separate approval.

---

## 5. Database / Schema Drift Audit

Runtime SQLite inspection (2026-08-16):

| TABLE | USED BY | CANONICAL? | DRIFT | RISK | RECOMMENDED ACTION |
|-------|---------|------------|-------|------|-------------------|
| `subscriptions` | D1 checkout, billing-api reads, expiration engine | **YES (paid entitlement)** | Columns include `provider_*`, `retry_count` | LOW | Keep; single write path via `confirmFromProvider` |
| `user_subscriptions` | `subscription-monetization-service.js` cancel/free insert | **LEGACY parallel** | Separate from D1; cancel writes here | **MEDIUM** | Step 9: redirect cancel to `subscriptions` or read-sync |
| `payments` | D1, commerce, marketplace, monetization legacy | **YES** | `payment_status` canonical; legacy code avoided | LOW | Keep |
| `invoices` | D1, commerce invoice service | **YES** | Rich columns vs older migrations | LOW | Document; no schema change |
| `enterprise_invoices` | enterprise-payment-service | Parallel | `amount` vs `total_amount` both exist | LOW | Use `amount` in code consistently |
| `payment_transactions` | enterprise domain | Parallel | `status` not `payment_status` | MEDIUM | Harden mutations only; no merge in Step 9 |
| `checkout_sessions` | legacy (Step 8 removed writes) | **ORPHAN** | Table still exists | INFO | Step 9: deprecate/410 any reintroduced writers |
| `marketplace_revenue_shares` | marketplace-service | **YES (marketplace)** | Created Step 6 in JS | LOW | Keep |
| `revenue_shares` | enterprise `revenueShare()` | Parallel (ads) | No marketplace columns | LOW | Do not use for marketplace |
| `wallets` | enterprise, wallet routes | Shared | — | LOW | Keep |
| `wallet_transactions` | enterprise | Shared | **`wallet-routes` uses wrong column `type`** | **MEDIUM** | Fix INSERT to `transaction_type` |
| `orders` | commerce + marketplace | Shared table | Different services; route shadowing | MEDIUM | Document; optional namespace split (Step 10+) |
| `pf_payment_transactions` | payment-financial-platform | Sandbox | Shadow ledger | MEDIUM | Harden webhook or isolate from prod |
| `pf_ledger_entries` | PF platform | Sandbox | — | LOW | — |
| `payment_webhooks` | PF platform | Log only | No signature metadata | MEDIUM | — |
| `webhook_events` | D1 webhook-handler | **YES** | — | LOW | Keep |

**PostgreSQL vs SQLite:** Code uses `pool.query` with `$1` placeholders bridged to SQLite; no Step 9 migration required.

---

## 6. Route / API Consolidation Audit

### Registration order (`server.js` — financial-relevant)

| Order | Router | Wins for |
|-------|--------|----------|
| 171 | `webhookRoutes` | `/api/payments/webhook/*` (before JSON parser) |
| 298 | `subscriptionRoutes` | `/api/subscriptions/create`, `/renew`, `/cancel` |
| 309–318 | payment, invoice, wallet, refund, subscriptionPayment, billing, … | module routes |
| 326 | `marketplaceOrderRoutes` | `/api/orders` (loses to commerce) |
| 342 | `orderRoutes` (commerce) | **`POST /api/orders`** |
| 368 | `monetizationEngine` | `/api/billing/*` parallel API |
| 386 | `paymentFinancialPlatform` | `/api/payments/orchestrate`, shadow webhook |
| 454 | `billingApi` | routes include full `/api/...` paths |

### Duplicate / shadowed routes

| Method + Path | Active handler | Shadowed / legacy | Action |
|---------------|----------------|-------------------|--------|
| `POST /api/subscriptions/create` | `subscription-routes.js` (#298) | `billing-api.js` (#454) | Remove or 410 shadow (Step 9) |
| `POST /api/orders` | commerce `order-routes` (#342) | marketplace (#326) | Document; marketplace unreachable for create |
| `POST /api/refunds` | `refund-routes.js` (#312) | `payment-financial-platform` (#386) | PF route unreachable |
| `POST /api/payments/webhook` | PF platform (#386) | Differs from D1 `/api/payments/webhook/stripe` | **Disable PF webhook settlement** |
| `POST /api/billing/process-renewals` | PF 410 | monetization `/billing/renewals/process` emits events only | OK |
| `POST /api/payments/stripe`, `/paypal` | `billing-api.js` | Delegates to `createSubscriptionCheckout` | OK (alias) |

### Unreachable but registered

- `billing-api.js`: `/api/subscriptions/create`, `/upgrade`, `/cancel`, `/my-plan` — all shadowed by earlier routers.
- `marketplace-order-routes.js`: `POST /api/orders` — shadowed by commerce.

### Should return 410 (candidates)

- Shadow `billing-api` subscription duplicates (already dead; explicit 410 reduces confusion).
- PF `POST /api/payments/webhook` if not removed — at minimum reject settlement events.

---

## 7. Authentication / Authorization Audit

### JWT implementations

| Middleware | Error shape | Used by |
|------------|-------------|---------|
| `src/middleware/legacy-auth.js` | `{ message: "Unauthorized" }` | **All payment module routes**, billing-api, commerce, marketplace |
| `src/middleware/auth.js` | `{ success: false, error: { code, message } }` | monetization-engine, payment-financial-platform, revenue-routes |

**Risk:** Dual auth is **maintenance/consistency** risk, not a bypass — both verify `JWT_SECRET` and populate `req.user`. Financial modules consistently use **legacy-auth**.

### Financial route auth summary

| Route area | Auth | Ownership | Client user_id |
|------------|------|-----------|----------------|
| `/api/subscriptions/*` | JWT | checkout uses `req.user.id` | blocked |
| `/api/payments/verify` | JWT | payment row + user match | blocked |
| `/api/payments/create` | JWT | `req.user.id` | amount from client (pending — OK) |
| `/api/payments/refund` | JWT | **weak** — enterprise refund by id only | N/A |
| `/api/wallet/*` | JWT | user scoped | blocked |
| `/api/recurring-billing/process` | admin | N/A | N/A |
| PF `/api/payments/webhook` | **none** | N/A | N/A |
| D1 webhooks | signature | provider | N/A |
| `GET /api/billing/payment-methods` | **none** | public catalog | OK |

**Admin:** `requireRole('admin')` / `requireAdmin` on renewal process, finance dashboards, recurring process.

---

## 8. Idempotency / Concurrency Audit

### Strong (exactly-once or terminal-safe)

- `confirmFromProvider()` — `UPDATE ... WHERE payment_status='pending'`
- `confirmCommercePayment()`, `confirmMarketplaceOrderPayment()`, `confirmLegacyPayment()`
- `confirmDeposit()` — wallet credit with balance CAS retry
- D1 webhook handler — DB `webhook_events.event_id`
- Marketplace revenue share — count guard before insert
- Expiration engine — `UPDATE ... WHERE status='active'`

### Weak / missing guards

| Path | Issue |
|------|-------|
| `enterprise.refundPayment()` | `UPDATE status='refunded'` without provider; wallet credit not tied to provider refund id |
| `payment-service.refundPayment()` | Updates to `refunded` **before** provider; no `WHERE payment_status='completed'` (**frozen file**) |
| `payment-financial-platform` webhook | `UPDATE ... WHERE status='pending'` OK but **no auth** — duplicate webhook replays safe for status, unsafe for first forgery |
| `payment-job` refund | Unconditional `UPDATE payments SET payment_status='refunded'` |
| `monetization.refund()` | Insert-only; no payment status transition |
| `processRecurringBilling()` | Advances schedule even if payment never verified |
| `vendorPayout()` + `withdrawFunds()` | Non-CAS wallet debit (read-modify-write) — race under concurrency |

### Race-prone application checks

- Enterprise wallet credit after verify: uses optimistic `balance = ?` update with retry path in `confirmDeposit` (good pattern elsewhere should be copied).

---

## 9. Background Jobs Audit

| Job | Location | Financial mutation | Provider? | Safe retry? |
|-----|----------|-------------------|-----------|-------------|
| Subscription expiration | `subscription-expiration-engine.js` | status → expired, free plan | N/A (entitlement) | **Yes** — idempotent SQL |
| Expiration cron | **inside expiration file** | daily 00:30 | — | **Not loaded by server.js** |
| Backup | `server.js` cron 02:00 | none | — | — |
| Analytics jobs | `src/analytics/analytics-jobs.js` | none financial | — | — |
| Payment job `verify` | `payment-job.js` | via verifyPayment | yes | mostly safe |
| Payment job `process` | `payment-job.js` | `payment_status='processing'` | **no** | duplicates OK but wrong |
| Payment job `refund` | `payment-job.js` | `payment_status='refunded'` | **no** | **unsafe** |
| `processRecurringBilling()` | admin route trigger | pending payments + date bump | partial | **unsafe** |
| `processDueRenewals()` | monetization admin | event emit only | N/A | safe |

**Disabled legacy:** `runRenewalJob()` throws Step 8 — jobs must not call it.

---

## 10. Test Quality / Regression Audit

### Strengths

- D1 flow: ownership, concurrency, webhook idempotency, renewal (44 tests)
- D2 Steps 1–8: comprehensive per-domain (229 tests)
- Commerce platform: 560 integration tests
- Provider integration tests with mock providers (69 tests)

### Gaps (missing negative / security tests)

| Gap | Priority |
|-----|----------|
| `POST /api/payments/refund` without provider confirmation | **HIGH** |
| PF unsigned `POST /api/payments/webhook` settlement rejection | **HIGH** |
| `payment-job` refund/process must not mutate without verify | **HIGH** |
| Enterprise `processRefund` provider requirement | HIGH |
| Wallet withdraw SQL column / ledger consistency | MEDIUM |
| `user_subscriptions` vs `subscriptions` cancel divergence | MEDIUM |
| Production guard with `NODE_ENV=production` negative tests | MEDIUM |
| Webhook signature failure tests for all three providers | MEDIUM |
| Cross-user refund attempt | MEDIUM |
| Concurrent wallet deposit verify | LOW |
| `ad_boosts` without payment negative test | LOW |

### Test hygiene notes

- Many D2 tests use isolated user IDs and cleanup — **good**
- Some tests depend on mock provider auto-success — **acceptable** for CI
- `payment-financial-platform.test.js` **validates presence** of unsigned webhook route — Step 9 should invert expectation after hardening
- `commerce-platform-tests.js` large shared DB — passes but order-dependent risk exists

---

## 11. Remaining Legacy Code Audit

| Item | Disposition | Notes |
|------|-------------|-------|
| `subscription-billing.js` disabled fns | **Remove/isolate** (Step 10+) | Dead throw-only; `_handleFailedRenewal` body may remain |
| `billing-api` shadow subscription routes | **Convert to 410 aliases or delete** | Unreachable |
| `checkout_sessions` table | **Leave** | No active writer post-Step 8 |
| `user_subscriptions` writes | **Isolate** | Cancel path only |
| `payment-financial-platform` mock gateways | **Isolate to dev** | Harden webhook |
| `monetization-engine` parallel billing | **Leave** with refund/boost hardening | Canonical subscribe delegates to checkout |
| `payment_transactions` domain | **Keep** | Harden refund/recurring |
| `createOrder()` disabled | F | Keep throw |
| Compatibility aliases (`/api/subscription/subscribe`, billing renew) | **Keep** | Step 8 verified |

---

## 12. Risk Matrix

### CRITICAL

| ID | File | Route/Function | Vulnerability | Exploit scenario | DB impact | Fix | Deps | Regression |
|----|------|----------------|---------------|------------------|-----------|-----|------|------------|
| C-1 | `enterprise-payment-service.js` | `refundPayment()`, `processRefund()` | Refund + wallet credit without provider | Authenticated user refunds completed enterprise txn → instant wallet credit | `payment_transactions.status`, `wallets.balance`, `wallet_transactions` | Require provider `refundPayment`; `WHERE status='completed'`; idempotent refund id | provider layer | Medium — add tests |
| C-2 | `payment-financial-platform.js` | `POST /api/payments/webhook` | Unsigned settlement | Attacker POSTs `payment_succeeded` + known reference → completes pf txn + ledger | `pf_payment_transactions`, `pf_ledger_entries` | Reject settlement OR require D1 webhook handler; 403 unsigned | none | Low for canonical; PF tests must update |

### HIGH

| ID | File | Route/Function | Vulnerability | Exploit scenario | DB impact | Fix | Deps | Regression |
|----|------|----------------|---------------|------------------|-----------|-----|------|------------|
| H-1 | `infrastructure/jobs/payment-job.js` | `action: 'refund'/'process'` | Direct status mutation | Worker job refunds payment without provider | `payments.payment_status` | Delegate to `verifyPayment` or disable actions | BullMQ worker | Low |
| H-2 | `server.js` | (missing require) | Expiration not wired | Subscriptions past `end_date` stay active | `subscriptions.status` | `require('./subscription-expiration-engine')` or register cron | expiration engine | Low |
| H-3 | `payment-service.js` | `refundPayment()` | DB-first refund | **Frozen** — local refunded before provider; retry skips provider | `payments`, `invoices`, `subscriptions` | Report; change only with explicit approval | D1 | High if changed |
| H-4 | `src/modules/payment/payment-routes.js` | `POST /api/payments/refund` | Routes to unsafe enterprise refund | HTTP-accessible bypass for enterprise txns | same as C-1 | Route to provider-aware refund | C-1 fix | Medium |

### MEDIUM

| ID | File | Issue | Fix |
|----|------|-------|-----|
| M-1 | `subscription-monetization-service.js` | Cancel writes `user_subscriptions` not `subscriptions` | Align cancel to canonical table |
| M-2 | `wallet-routes.js` | Wrong column `type` on withdraw INSERT | Use `transaction_type`, `user_id`, `balance_after` |
| M-3 | `enterprise-payment-service.js` | `processRecurringBilling` advances date without settlement | Advance only after verify or queue verify job |
| M-4 | `monetization-engine.js` | `refund()` no provider; `ad_boosts` no payment | Harden or disable |
| M-5 | Route shadowing | `/api/orders` marketplace unreachable | Document or namespace |
| M-6 | Dual auth middleware | legacy vs auth response shapes | Document; consolidate in future phase |
| M-7 | `createRecurringBilling` | Client-supplied amount stored | Validate against plan catalog |

### LOW

| ID | Issue |
|----|-------|
| L-1 | Dead shadow routes in `billing-api.js` |
| L-2 | `checkout_sessions` orphan table |
| L-3 | `GET /api/invoices/:number` on PF platform without auth (read leak) |
| L-4 | Enterprise `revenueShare()` callable without payment linkage |

### INFORMATIONAL

| ID | Issue |
|----|-------|
| I-1 | Stripe SDK not in package.json — mock in dev by design |
| I-2 | 405/405 tests green — gaps are coverage not failures |
| I-3 | `provider-production-guard.js` added Step 6 — effective for prod |

---

## 13. Exact Recommended D2 Step 9 Implementation Plan

**Principle:** Smallest safe diff; do not touch frozen D1 checkout/webhook unless approved.

### Step 9.1 — Enterprise refund hardening (Priority: P0)

| Field | Value |
|-------|-------|
| **Files** | `enterprise-payment-service.js`, `src/modules/payment/payment-routes.js` |
| **Functions** | `refundPayment()`, `processRefund()`, `POST /api/payments/refund` |
| **Why** | C-1 HTTP-accessible wallet credit without provider |
| **Security objective** | Refunds require provider confirmation + idempotent terminal guards |
| **Dependencies** | `createPaymentProvider`, existing verify helpers |
| **Tests to add** | `test/d2-step9-enterprise-refund-tests.js` — no provider → no credit; cross-user; double refund |
| **Keep green** | All 405 security tests + commerce 560 |
| **Rollback** | Revert enterprise refund functions only |

### Step 9.2 — Disable PF unsigned webhook settlement (Priority: P0)

| Field | Value |
|-------|-------|
| **Files** | `payment-financial-platform.js` |
| **Route** | `POST /api/payments/webhook` |
| **Why** | C-2 forged settlement |
| **Security objective** | Fail-closed: log only or 403 on settlement events; direct to D1 webhooks |
| **Dependencies** | None |
| **Tests** | Update `payment-financial-platform.test.js` + new negative webhook tests |
| **Keep green** | D1 webhook tests unchanged |
| **Rollback** | Restore handler body (not recommended) |

### Step 9.3 — Payment job safe delegation (Priority: P1)

| Field | Value |
|-------|-------|
| **Files** | `infrastructure/jobs/payment-job.js` |
| **Functions** | `process`, `refund` cases |
| **Why** | H-1 background bypass |
| **Security objective** | Jobs may only verify via provider paths or mark processing without completing |
| **Tests** | Job unit tests with mock queue payload |
| **Rollback** | Revert switch cases |

### Step 9.4 — Wire subscription expiration engine (Priority: P1)

| Field | Value |
|-------|-------|
| **Files** | `server.js` (single require line) |
| **Functions** | `require('./subscription-expiration-engine')` |
| **Why** | H-2 operational entitlement correctness |
| **Security objective** | Expired paid subs cannot retain active entitlements indefinitely |
| **Tests** | `test/d2-step9-expiration-engine-tests.js` — idempotent expire |
| **Frozen conflict** | `server.js` not frozen — safe to modify |
| **Rollback** | Remove require |

### Step 9.5 — Wallet withdraw schema fix (Priority: P2)

| Field | Value |
|-------|-------|
| **Files** | `src/modules/payment/wallet-routes.js` |
| **Route** | `POST /api/wallet/withdraw` |
| **Why** | M-2 broken INSERT / missing audit fields |
| **Security objective** | Accurate ledger after `secureWithdraw` |
| **Tests** | Withdraw creates valid `wallet_transactions` row |
| **Rollback** | Revert INSERT |

### Step 9.6 — Subscription cancel table alignment (Priority: P2)

| Field | Value |
|-------|-------|
| **Files** | `subscription-monetization-service.js` (+ callers if any) |
| **Function** | `cancelSubscription()` |
| **Why** | M-1 dual-table drift |
| **Security objective** | Cancel affects canonical `subscriptions` entitlement |
| **Tests** | Cancel updates `subscriptions.status`, not only `user_subscriptions` |
| **Rollback** | Revert cancel SQL |

### Step 9.7 — Recurring billing job safety (Priority: P2)

| Field | Value |
|-------|-------|
| **Files** | `enterprise-payment-service.js`, `src/modules/payment/billing-routes.js` |
| **Function** | `processRecurringBilling()` |
| **Why** | M-3 schedule advance without settlement |
| **Security objective** | `next_billing_date` advances only after verified payment or explicit retry policy |
| **Tests** | Recurring process creates pending; date unchanged until verify |
| **Rollback** | Revert date logic |

### Step 9.8 — Monetization refund/boost hardening (Priority: P3)

| Field | Value |
|-------|-------|
| **Files** | `monetization-engine.js` |
| **Functions** | `refund()`, `POST /api/billing/boosts` |
| **Why** | M-4 non-payment entitlements |
| **Security objective** | Refund via provider path; boosts require payment initiation |
| **Tests** | Negative: boost without pay fails |
| **Rollback** | Revert |

### Step 9.9 — Route cleanup (Priority: P3)

| Field | Value |
|-------|-------|
| **Files** | `billing-api.js` |
| **Routes** | Shadow `/api/subscriptions/*` duplicates |
| **Why** | L-1 maintenance / confusion |
| **Security objective** | Explicit 410 or remove dead handlers |
| **Tests** | Extend Step 8 static audit |
| **Rollback** | Restore handlers (harmless shadows) |

### Step 9.10 — D1 refund ordering (Priority: DEFER — frozen)

| Field | Value |
|-------|-------|
| **Files** | `payment-service.js` |
| **Why** | H-3 DB-before-provider |
| **Action** | **Report only in Step 9**; implement in D3 or with explicit D1 amendment |
| **Security objective** | Provider-first refund with `WHERE payment_status='completed'` |

---

## 14. Files That Would Be Modified in Step 9

| File | Steps |
|------|-------|
| `enterprise-payment-service.js` | 9.1, 9.7 |
| `src/modules/payment/payment-routes.js` | 9.1 |
| `payment-financial-platform.js` | 9.2 |
| `infrastructure/jobs/payment-job.js` | 9.3 |
| `server.js` | 9.4 |
| `src/modules/payment/wallet-routes.js` | 9.5 |
| `subscription-monetization-service.js` | 9.6 |
| `monetization-engine.js` | 9.8 |
| `billing-api.js` | 9.9 |
| `test/d2-step9-*.js` (new) | all |
| `test/payment-financial-platform.test.js` | 9.2 (expectation update) |

---

## 15. Files That Must Remain Frozen

| File | Reason |
|------|--------|
| `src/payments/subscription-checkout.js` | D1 canonical activation |
| `src/payments/webhook-handler.js` | D1 signed webhooks |
| `src/modules/payment/payment-helpers.js` | D1 helpers |
| D1 subscription paths in `payment-service.js` (verify → confirmFromProvider) | D1 contract |
| D2 Steps 1–8 disabled throws and hardened verify paths | Regression baseline |
| Provider implementations (`stripe-provider.js`, etc.) | Unless production bug proven |
| Database schema | No migrations in Step 9 |
| Existing test files (except new Step 9 suites and PF test expectation) | Baseline 405/405 |

**Frozen conflict flagged:** `payment-service.refundPayment()` needs provider-first ordering — defer or require explicit unfreeze approval.

---

## 16. Required Test Plan (Step 9)

### New suites

1. **`test/d2-step9-enterprise-refund-tests.js`** (~15 tests)  
   - Refund without provider → no wallet credit  
   - Double refund idempotency  
   - Cross-user refund 403  
   - Partial refund bounds  

2. **`test/d2-step9-pf-webhook-tests.js`** (~8 tests)  
   - Unsigned `payment_succeeded` → no `completed`  
   - D1 webhook path still works (smoke)  

3. **`test/d2-step9-expiration-engine-tests.js`** (~6 tests)  
   - Expired active sub → expired + free plan  
   - Double-run idempotent  

4. **`test/d2-step9-payment-job-tests.js`** (~6 tests)  
   - `refund` action does not set refunded without provider  

5. **`test/d2-step9-wallet-withdraw-tests.js`** (~4 tests)  
   - Valid `wallet_transactions` schema on withdraw  

### Existing suites that must remain green

All 14 suites listed in §2 — **405/405 + 560/560**.

### CI recommendation

Run full sequence after each Step 9 sub-step; do not batch without intermediate green runs.

---

## 17. Final Recommendation

Proceed with **D2 Step 9** as a **parallel-subsystem closure** phase:

1. **First** close CRITICAL gaps: enterprise HTTP refund bypass and PF unsigned webhook.  
2. **Second** wire expiration and fix background job mutations.  
3. **Third** address schema drift (wallet withdraw, subscription cancel table).  
4. **Defer** D1 `payment-service.refundPayment` reorder until explicit D1 change window.  
5. **Do not** merge subscription tables or add Stripe SDK in Step 9 unless ops mandates production Stripe live mode.

The canonical D1 paid lifecycle remains sound and well-tested. Step 9 eliminates the remaining **alternate roads to money movement** that Steps 1–8 intentionally left adjacent.

---

**D2 STEP 9 DISCOVERY COMPLETE — IMPLEMENTATION NOT STARTED.**
