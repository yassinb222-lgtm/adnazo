# D2 Discovery & Gap Analysis

**Date:** 2026-08-16  
**Scope:** Discovery only — no D2 implementation, no schema changes, no D1 modifications  
**D1 baseline (verified this session):**

| Command | Result |
|---------|--------|
| `node test/subscription-payment-flow-tests.js` | **44/44 PASS** |
| `node test/payment-integration-tests.js` | **69/69 PASS** |
| `node test/subscription-tests.js` | **11/11 PASS** |
| `node test/run-tests.js` | **56/56 PASS** |

---

## 1. Current Architecture

### Canonical D1 flow (FROZEN — working as designed)

```
initiateCheckout() / initiateRenewal() / activateFreePlan()
    ↓
Paid: subscription=incomplete, payment=pending, invoice=pending
Free: subscription=active (no fake payment)
    ↓
Provider confirmation
    ↓
verifyPayment()  OR  signed webhook (/api/payments/webhook/{stripe,paypal,cmi})
    ↓
confirmFromProvider()  ← ONLY paid activation path
    ↓
subscription=active, payment=completed, invoice=paid
```

### Active HTTP layers (coexisting)

| Layer | Mount | Role |
|-------|-------|------|
| `src/modules/payment/webhook-routes.js` | `/api/payments/webhook` (#171, before JSON parser) | **D1 canonical webhooks** |
| `src/modules/subscription/subscription-routes.js` | `/api` (#298) | Plans, create, renew, cancel, history |
| `src/modules/payment/subscription-routes.js` | `/api` (#313) | `/api/subscription/subscribe`, `/api/renew-subscription` |
| `src/modules/payment/payment-routes.js` | `/api` (#309) | Verify/create — D1 when row in `payments`, else enterprise fallback |
| `billing-api.js` | root (#454) | Secondary billing/subscription aliases |
| `monetization-engine.js` | `/api` (#368) | Parallel billing subsystem |
| `payment-financial-platform.js` | `/api` (#386) | Sandbox `pf_*` tables + **unauthenticated renewal bypass** |
| `enterprise-payment-service.js` | via payment module routes | Parallel `payment_transactions` domain |

### Data model (dual-stack)

- **D1 canonical tables:** `subscriptions`, `payments` (`payment_status`), `invoices`, `subscription_plans`, `webhook_events`
- **Legacy parallel:** `user_subscriptions`, `payment_transactions`, `checkout_sessions`, `pf_*` shadow tables
- **Entitlement reads:** `src/utils/subscription-helpers.js` → `subscriptions` (D1)
- **Some writes still target:** `user_subscriptions` (monetization service cancel), `payment_transactions` (enterprise)

---

## 2. D1 Frozen Components

Do not modify behavior without proven D1 regression:

| File | Frozen capability |
|------|-------------------|
| `src/payments/subscription-checkout.js` | `initiateCheckout`, `confirmFromProvider`, `initiateRenewal`, `activateFreePlan` |
| `payment-service.js` | `verifyPayment()` subscription path |
| `src/payments/webhook-handler.js` | Signed webhook → `confirmFromProvider` |
| `src/modules/payment/subscription-routes.js` | Canonical subscribe/renew HTTP |
| `src/modules/payment/payment-routes.js` | Verify HTTP (D1 branch) |
| `src/modules/payment/payment-helpers.js` | `createPaymentRecord` pending default |
| `billing-api.js` | D1 Step 8 hardening (unsigned webhook block, checkout delegation) |
| `monetization-engine.js` | D1 subscribe() throw + HTTP subscribe → checkout |
| `subscription-monetization-service.js` | D1 create/renew throws |
| `infrastructure/jobs/payment-job.js` | Verify → `paymentService.verifyPayment` |
| `test/subscription-payment-flow-tests.js` | 44-case D1 regression suite |

---

## 3. Remaining Security Risks

### CRITICAL

| ID | File / Route | Current behavior | Impact | Reachable | Bypasses D1 | Fix | Deps | Difficulty |
|----|--------------|------------------|--------|-----------|-------------|-----|------|------------|
| SEC-01 | `payment-financial-platform.js` `POST /api/billing/process-renewals` | No auth; `UPDATE subscriptions SET end_date=datetime('now','+30 days')` for due active subs | Extends paid entitlement without payment or `confirmFromProvider` | **Yes** — mounted, no middleware | **YES** | Disable route, require admin auth + `initiateRenewal`, or remove module from production mount | None for guard | **Easy** |
| SEC-02 | `payment-financial-platform.js` multiple routes | `/api/payments/orchestrate`, `/api/payments/:gateway/:action`, `/api/payments/webhook`, `/api/refunds`, `/api/payouts/request`, `/api/fraud/check`, `/api/admin/finance-dashboard` — **no auth** | Financial mutations on `pf_*` tables; mock gateways always return `completed` on verify | **Yes** | Partial (shadow tables, not canonical `payments`) | Unmount in production or gate behind admin + env flag | Ops decision | **Easy** |

### HIGH

| ID | File / Route | Current behavior | Impact | Reachable | Bypasses D1 | Fix | Deps | Difficulty |
|----|--------------|------------------|--------|-----------|-------------|-----|------|------------|
| SEC-03 | `enterprise-payment-service.js` `createPayment()` | Inserts `payment_transactions` pending then immediately `UPDATE status='completed'` (or flagged) — no provider call | Wallet/deposit flows complete without provider proof | **Yes** via `POST /api/payments/create` | No subscription bypass; **yes** for enterprise ledger | Route through real provider or mark as sandbox-only; separate from production | Provider layer | **Medium** |
| SEC-04 | `enterprise-payment-service.js` `verifyPayment()` | `UPDATE payment_transactions SET status='completed'` if pending — no external verification | Client can self-verify enterprise transactions | **Yes** via `POST /api/payments/verify` when no canonical `payments` row | No D1 subscription bypass | Remove fallback or require provider proof | payment-routes | **Medium** |
| SEC-05 | `monetization-engine.js` `POST /api/billing/payments` | `processPayment()` → `INSERT payments ... status='succeeded'`, `UPDATE invoices SET status='paid'` | Marks invoices paid without provider verification | **Yes** (auth required) | **YES** within monetization ledger (wrong column semantics) | Deprecate route or delegate to D1 verify | Schema alignment | **Medium** |
| SEC-06 | `billing-api.js` | **No JWT middleware** — uses `req.user?.id` but never parses `Authorization` header | All billing-api authenticated routes return 401 even with valid token; admin stats route has **no auth at all** | **Yes** | Indirect — broken auth, open admin stats | Add `legacy-auth` middleware; protect admin stats | Frontend billing pages | **Easy** |
| SEC-07 | `billing-api.js` `GET /api/billing/admin/stats` | No authentication; queries use wrong column `payments.status` (live schema: `payment_status`) | Unauthenticated admin revenue endpoint; always returns 0/wrong data | **Yes** | No | Auth + admin role + fix SQL column | SEC-06 | **Easy** |
| SEC-08 | `src/payments/providers/stripe-provider.js` mock webhook | When Stripe SDK absent, `verifyWebhookSignature` parses JSON without HMAC | Tampered webhooks accepted in dev/mock deployments | **Yes** when `STRIPE_SECRET_KEY` unset / SDK missing | **YES** if deployed without SDK+secret | Require SDK+secret in production; fail closed in prod | `@stripe/stripe-node` dep | **Medium** |

### MEDIUM

| ID | File / Route | Current behavior | Impact | Reachable | Bypasses D1 | Fix | Deps | Difficulty |
|----|--------------|------------------|--------|-----------|-------------|-----|------|------------|
| SEC-09 | `src/modules/payment/invoice-routes.js` `POST /api/invoices/:id/pay` | Uses `enterprisePaymentService.payInvoice` | Invoice paid without D1 provider confirmation | **Yes** (auth) | No subscription; yes invoice ledger | Route through D1 or enterprise provider verify | wallet-dashboard | **Medium** |
| SEC-10 | `src/payments/subscription-billing.js` `createSubscription()` / `processRenewal()` | Direct `INSERT subscriptions ... active`; renewal extends dates without `confirmFromProvider` | Latent programmatic bypass if called | **No HTTP**; via `paymentService.createSubscription()` | **YES** if invoked | Hard-disable or wrap with D1 checkout | None | **Easy** |
| SEC-11 | `payment-financial-platform.js` `POST /api/payments/webhook` | Unsigned body updates `pf_payment_transactions` | Shadow-table completion without signature | **Yes** (canonical webhook router wins for `/stripe\|paypal\|cmi` suffix paths) | No canonical bypass | Unmount or document sandbox-only | SEC-02 | **Easy** |
| SEC-12 | Dual auth middleware | `legacy-auth` vs `src/middleware/auth` used on different routers | Inconsistent role checks (`requireRole` vs `requireAdmin`) | **Yes** | No | Standardize on one auth module | Route audit | **Medium** |

### LOW / INFO

| ID | Issue | Notes |
|----|-------|-------|
| SEC-13 | Rate limits disabled in non-production | `server.js` skips global limiter when `NODE_ENV !== 'production'` |
| SEC-14 | Payment rate limit 60/15min | Applied via `route-rate-limits.js` for `/api/billing`, `/api/payments`, etc. — adequate but not per-user |
| SEC-15 | CORS configurable | `server.js` uses whitelist; verify production `ALLOWED_ORIGINS` |
| SEC-16 | No CSRF tokens | JWT Bearer API — acceptable for SPA; cookie auth would need CSRF |
| SEC-17 | Helmet enabled in production only | Standard pattern |

---

## 4. Remaining Payment Risks

| Severity | Issue | File | Details |
|----------|-------|------|---------|
| CRITICAL | Unauthenticated subscription date extension | `payment-financial-platform.js:188-201` | See SEC-01 |
| HIGH | Enterprise auto-complete on create | `enterprise-payment-service.js:14-52` | See SEC-03 |
| HIGH | Verify fallback completes without provider | `payment-routes.js:55`, `payment-job.js:65-74` | Enterprise path when canonical row missing |
| HIGH | Monetization payment without provider | `monetization-engine.js:326-333` | See SEC-05 |
| MEDIUM | Non-subscription verify still sets `payment_status=completed` directly | `payment-service.js:331-335` | Acceptable for non-subscription after provider confirm — document boundary |
| MEDIUM | `billing-api` admin stats wrong column | `billing-api.js:619-638` | Uses `payments.status` not `payment_status` |
| MEDIUM | Currency inconsistency | Multiple | `checkout_sessions` default USD; D1 code default MAD; billing-api fallback USD |
| LOW | Abandoned checkout cleanup | `checkout_sessions` | No cron/TTL cleanup observed |
| LOW | Incomplete subscription cleanup | — | No job to expire `incomplete` subs after N days |
| INFO | `payment-job.js` refund action | Direct `UPDATE payments SET payment_status='refunded'` | Bypasses provider refund API for job-triggered refunds |

---

## 5. Remaining Subscription Risks

| Severity | Issue | File | Details |
|----------|-------|------|---------|
| HIGH | Dual subscription tables | `subscriptions` vs `user_subscriptions` | Cancel via `subscription-monetization-service` may not affect D1 entitlements |
| HIGH | `subscription.html` dead endpoint | `subscription.html:395` | POST `/api/subscribe` removed — paid checkout broken |
| MEDIUM | Status spelling split | `canceled` vs `cancelled` | `subscription-billing.js` vs D1 checkout/webhook |
| MEDIUM | Expiration engine not wired | `subscription-expiration-engine.js` | Not mounted/cronned in `server.js` — expired subs may stay `active` |
| MEDIUM | `subscription-billing.runRenewalJob()` | Latent | Documented but not registered in cron; if invoked, bypasses D1 |
| LOW | Free plan INSERT on cancel (multiple paths) | `billing-api`, `subscription-routes`, expiration engine | Legitimate B-path; ensure idempotent |
| LOW | `pending_plan_id` downgrade | `billing-api.js` downgrade route | Scheduled downgrade — verify end-of-period logic tested |
| INFO | Multiple active subs possible | `subscription-checkout.js` cancels prior active on confirm | Tested in D1 suite; monitor edge cases |

---

## 6. Provider Integration Gaps

### Package / runtime

| Provider | SDK in `package.json` | Runtime mode | Risk |
|----------|----------------------|--------------|------|
| Stripe | **Not listed** (`@stripe/stripe-node` absent) | Always mock unless manually installed | **HIGH** — verify always returns `succeeded`; webhooks skip HMAC |
| PayPal | **Not listed** | Mock when credentials missing/test-like | **HIGH** in dev |
| CMI | N/A (HTTP/HMAC) | Requires `CMI_MERCHANT_ID` + `CMI_STORE_KEY` | **MEDIUM** — throws if missing at checkout |

### Stripe (`src/payments/providers/stripe-provider.js`)

| Area | Status | Gap |
|------|--------|-----|
| Payment Intents | Implemented (real + mock) | Mock auto-succeeds on verify |
| Webhook HMAC | Real when SDK+secret; mock parses JSON | SEC-08 |
| Customer IDs | `getOrCreateCustomer` mock | No persistent Stripe customer mapping in DB beyond checkout fields |
| Subscription IDs | `createSubscription` mock returns active | Provider subscription not wired to D1 renewal |
| Refunds | Mock + real | OK |
| Sandbox/live | Via `STRIPE_SECRET_KEY` prefix | No startup validation that prod keys ≠ test keys |
| Timeouts/retries | Not implemented | Provider calls have no explicit timeout |

### PayPal (`src/payments/providers/paypal-provider.js`)

| Area | Status | Gap |
|------|--------|-----|
| Live API gate | `_shouldUseLiveApi()` | Good credential detection |
| Webhook verification | Implemented | Requires `PAYPAL_WEBHOOK_ID` |
| OAuth token cache | In-memory | Lost on restart |
| Mock mode | Returns succeeded | Same dev risk as Stripe |

### CMI (`src/payments/providers/cmi-provider.js`)

| Area | Status | Gap |
|------|--------|-----|
| Redirect flow | Implemented | Requires return/cancel URLs from checkout |
| HMAC signature | `_generateSignature` | CMI version-specific format may need vendor validation |
| Webhook/callback | `verifyWebhookSignature` | Test against CMI sandbox docs |
| Status `00` | Normalized in D1 | OK |

### Configuration (`.env.example`)

Present: `STRIPE_*`, `PAYPAL_*`, `CMI_*`, `PAYMENT_PROVIDER`, `SUBSCRIPTION_DURATION_DAYS`, `GRACE_PERIOD_DAYS`, `MAX_RETRY_ATTEMPTS`  
**Gap:** No startup validator that refuses production boot without real credentials.

---

## 7. Webhook Gaps

| Severity | Issue | Details |
|----------|-------|---------|
| CRITICAL | Mock Stripe webhook accepts unsigned payload | SEC-08 — production deployment risk |
| HIGH | Legacy unsigned webhooks still mounted | `payment-financial-platform` `/api/payments/webhook`; `billing-api` blocks activation but records event |
| MEDIUM | Webhook replay window | Stripe HMAC checks timestamp in `_verifyWebhookHmac`; no explicit replay TTL documented |
| MEDIUM | Unknown event types | Handled with `paymentMatched=false` — OK per D1 tests |
| LOW | `payment_webhooks` (pf) vs `webhook_events` (D1) | Two idempotency stores — confusing ops |
| INFO | D1 idempotency | `webhook_events.event_id UNIQUE` — tested (TEST 26-27) |
| INFO | Raw body ordering | Webhook routes mounted before `express.json()` — correct |

---

## 8. Frontend Payment/Subscription Gaps

### Endpoint classification

| Endpoint | Class | Used by |
|----------|-------|---------|
| `POST /api/subscriptions/create` | **A** | None (canonical, unused) |
| `POST /api/subscription/subscribe` | **A** | None |
| `POST /api/billing/subscribe` | **A** | None |
| `POST /api/renew-subscription` | **A** | None |
| `POST /api/billing/renew` | **A** | `billing-dashboard.html` |
| `POST /api/payments/verify` | **A** | None in HTML frontends |
| `GET /api/plans`, `/api/my-subscription` | **B** | `subscription.html`, `pricing.html`, `billing.html` |
| `GET /api/billing/*` | **B** (broken auth on router) | `billing-dashboard.html` |
| `POST /api/subscribe` | **C** | `subscription.html` — **dead route** |
| `POST /api/invoices/:id/pay` | **D** | `wallet-dashboard.html` — enterprise bypass |
| `POST /api/payments/create` | **D** | Launch scripts — enterprise auto-complete |

### Critical frontend gaps

| Severity | File | Gap |
|----------|------|-----|
| CRITICAL | `subscription.html` | Calls dead `POST /api/subscribe`; no `checkout_url`/`client_secret` handling; users cannot complete paid checkout |
| HIGH | No frontend verify/poll flow | After provider redirect, no page calls `POST /api/payments/verify` |
| HIGH | `billing-dashboard.html` | Sends Bearer token to `billing-api` which **does not parse JWT** — likely always 401 |
| MEDIUM | Mobile app | `CheckoutScreen.tsx` is marketplace-only; no subscription API client |
| MEDIUM | Success/cancel callback pages | No dedicated Stripe/PayPal return handlers observed |
| LOW | `pricing.html` | Redirects to broken `subscription.html` |

---

## 9. Database Gaps

### Live schema vs runtime (verified on `adsmarket.db`)

| Severity | Gap | Impact |
|----------|-----|--------|
| HIGH | `subscriptions.canceled_reason` missing | `subscription-billing.cancelSubscription()` SQL fails |
| HIGH | `subscription_plans.currency` missing | Inconsistent currency; renewal job SELECT may fail |
| HIGH | `subscription_plans.provider_price_id` missing | Stripe price mapping uses plan id as fallback |
| HIGH | `monetization-engine` expects `payments.status`, `payments.invoice_id` | Engine payment paths incompatible with live schema |
| MEDIUM | `payments` / `invoices` no FKs on live DB | Orphan rows possible |
| MEDIUM | Missing indexes | `payments.subscription_id`, `payments.payment_status`, `invoices.payment_id` |
| MEDIUM | `user_subscriptions` vs `subscriptions` drift | Entitlement desync |
| MEDIUM | `checkout_sessions.currency` default USD vs MAD | Wrong currency in sessions |
| LOW | Duplicate indexes on `subscriptions.user_id` | `idx_subscriptions_user_id` + `idx_subs_user` |
| LOW | `server.js` bootstrap creates `subscriptions` FK to `subscription_plans` without creating plans table first | Fresh DB bootstrap fragile |

### Reconciliation status

- Phase B reconcile (`payment-schema-reconcile.js`) — **applied** for core D1 columns
- `migrations/reconcile_payment_schema_phase_b.sql` — stub only
- No Phase C migration for remaining gaps

---

## 10. Legacy Systems

| Module | Mounted | Reachable | Frontend | Cron/Jobs | Mutates financial state | Mutates entitlement | Canonical? | Bypass D1? |
|--------|---------|-----------|----------|-----------|------------------------|---------------------|------------|------------|
| `billing-api.js` | Yes (#454) | Yes | billing-dashboard (broken auth) | No | Cancel/downgrade; D1 checkout | Free plan on cancel | Mixed — paid paths D1 | **Low** paid; admin stats open |
| `monetization-engine.js` | Yes (#368) | Yes | None | `/api/billing/renewals/process` (admin) | `/api/billing/payments` | Cancel | Legacy parallel | **High** on payments route |
| `subscription-monetization-service.js` | Library | Via routes | `/api/plans` | No | Cancel on `user_subscriptions` | Featured ads | Legacy | **Low** paid (throws); **Medium** cancel drift |
| `payment-financial-platform.js` | Yes (#386) | Yes | None | No | `pf_*` + **canonical subs extend** | **YES** via process-renewals | Legacy sandbox | **CRITICAL** |
| `enterprise-payment-service.js` | Via payment modules | Yes | wallet, launch scripts | payment-job fallback | `payment_transactions`, wallets | No subs | Legacy parallel | **High** enterprise ledger |
| `subscription-billing.js` | Library | No HTTP | None | Not wired | createSubscription active insert | YES if called | Superseded | **High** latent |
| `checkout_sessions` | Table | billing-api create-checkout | None | No | Session only | No | Legacy session | No activation |
| `user_subscriptions` | Table | monetization service | None | No | Cancel writes | Wrong table vs D1 reads | Legacy | Desync not bypass |
| `payment_transactions` | Table | enterprise routes | wallet | payment-job | Auto-complete | No subs | Legacy | Enterprise only |

---

## 11. API/Route Gaps

### Duplicate / shadowed routes

| Path | Winner | Loser (dead registration) |
|------|--------|----------------------------|
| `POST /api/subscriptions/create` | subscription-routes (#298) | billing-api (#454) |
| `POST /api/subscriptions/cancel` | subscription-routes | billing-api |
| `GET /api/subscriptions/my-plan` | subscription-routes | billing-api |
| `GET /api/billing/invoices` | monetization-engine (#368) | billing-api |
| `POST /api/billing/cancel` | monetization-engine | billing-api |
| `POST /api/coupons` | coupon-routes (#314) | subscription-coupon-routes (#353) |

### Inconsistencies

| Issue | Severity |
|-------|----------|
| Three subscribe entry points (only two mounted with auth) | MEDIUM |
| `billing-api` manual auth vs `legacy-auth` middleware elsewhere | HIGH |
| Enterprise vs D1 verify on same `/api/payments/verify` | HIGH |
| Response shape differences (`checkout_url` vs `checkoutUrl`) | MEDIUM |
| Admin revenue endpoints use different tables/columns | MEDIUM |

### Dead routes (comments only in server.js)

- `POST /api/subscribe` — removed; frontend still references

---

## 12. Authentication & Authorization

| Severity | Issue | Location |
|----------|-------|----------|
| CRITICAL | Unauthenticated financial + renewal routes | `payment-financial-platform.js` |
| HIGH | `billing-api.js` no JWT parsing | All `req.user?.id` checks always fail unless body injection |
| HIGH | Open admin billing stats | `GET /api/billing/admin/stats` |
| MEDIUM | IDOR mostly covered on D1 verify | D1 tests TEST 6-8 PASS |
| MEDIUM | Enterprise verify ownership | Uses `user_id` match on `payment_transactions` — OK |
| LOW | Token revocation | `checkRevoked` middleware before routes — OK |
| INFO | JWT secret | Required via env; tests set fallback secret |

---

## 13. Operational/Infrastructure Gaps

| Area | Implemented | Gap |
|------|-------------|-----|
| Logging | Winston + payment service logs | Possible sensitive data in webhook payload logs — audit |
| Graceful shutdown | Partial | No in-flight payment drain documented |
| Cron | Backup 2am; analytics jobs | **No subscription expiration cron**; **no renewal job**; **no abandoned checkout cleanup** |
| BullMQ / Redis | `worker.js` queues | Payment job exists but renewal/expiration not scheduled |
| SQLite concurrency | Single writer | Race guards in D1 (`WHERE payment_status='pending'`) — tested |
| Health endpoints | `/api/health`, webhook health | No payment-provider readiness check |
| Metrics | monitoring middleware | No payment success/failure metrics |
| Reconciliation | Phase B schema reconcile at startup | No payment/subscription reconciliation job |
| Failed payment recovery | — | No retry scheduler for pending payments |
| Provider mock in prod | — | No guard preventing mock mode in production |

---

## 14. Testing Gaps

### Covered (D1)

- 44-case security/flow suite — comprehensive backend D1
- 69 payment integration tests — providers, webhooks, env
- 11 subscription smoke tests — module/table existence
- 56 run-tests — broad categories including 5 payment tests (smoke-level)

### Uncovered / weak

| Gap | Severity | Notes |
|-----|----------|-------|
| Frontend E2E checkout | HIGH | No browser test for subscription.html → D1 checkout |
| `billing-api` auth | HIGH | No test that JWT works on billing routes |
| `payment-financial-platform` bypass | CRITICAL | Test exists for route presence, not D1 bypass rejection |
| Enterprise auto-complete | HIGH | Not in D1 suite (by design — separate domain) |
| Provider live SDK integration | MEDIUM | All tests run mock mode |
| `monetization-engine.test.js` | MEDIUM | Uses wrong schema columns; fixed USER id — **DB pollution risk** |
| Concurrency beyond webhooks | LOW | D1 TEST 28 covers verify/webhook race |
| Tier0/tier1 tests | INFO | Exist (`test:tier1` script) but not in required 4-suite run |
| Mobile subscription | MEDIUM | Zero coverage |
| Expiration engine | MEDIUM | No tests; not wired |
| Load tests | INFO | `test/load/` exists; not payment-focused |

### Test DB isolation

- D1 suite: good — run-scoped user IDs `880000000+`, cleanup
- `monetization-engine.test.js`: fixed `USER=999301` — UNIQUE constraint risk on shared DB
- `run-tests.js`: mostly unit/mock — low pollution

---

## 15. Dead/Duplicate Code

| Item | Type | Recommendation (D2+) |
|------|------|----------------------|
| `POST /api/subscribe` comment block | Dead server.js comments | Remove comments; fix frontend |
| Shadowed billing-api routes | Duplicate registration | Deprecate or remove losers |
| `subscription-coupon-routes` | Shadowed by coupon-routes | Merge or unmount |
| `payment-financial-platform` canonical subs mutation | Dangerous duplicate | Disable first |
| `user_subscriptions` table | Stale parallel model | Migrate reads/writes to `subscriptions` |
| `server.js` lines 462-525 | Comment stubs for removed routes | Cleanup |
| `subscription-billing.createSubscription` | Dead HTTP path | Hard-disable |

---

## 16. Risk Classification

### Summary matrix

| Severity | Count | Top items |
|----------|-------|-----------|
| **CRITICAL** | 3 | process-renewals bypass; pf platform unauthenticated routes; subscription.html broken checkout |
| **HIGH** | 14 | Enterprise auto-complete; billing-api auth; dual tables; provider mock prod; monetization payments |
| **MEDIUM** | 18 | Schema drift; expiration not wired; frontend verify gap; API inconsistencies |
| **LOW** | 12 | Cleanup jobs; index gaps; comment debt |
| **INFO** | 8 | Documentation; tier tests; CORS/rate limit dev behavior |

### Static pattern classification (repository search)

| Pattern | D1 canonical (A) | Free/cancel (B) | Legacy (C) | Test (D) | Enterprise (E) | Read-only (F) |
|---------|------------------|-----------------|------------|----------|----------------|---------------|
| `payment_status = 'completed'` | subscription-checkout, payment-service (non-sub) | — | webhook-handler (non-sub) | D1 tests | — | monetization revenue queries |
| `INSERT subscriptions active` | activateFreePlan, confirmFromProvider | cancel→free paths | subscription-billing, expiration engine | monetization test | — | — |
| `UPDATE subscriptions active` | confirmFromProvider | — | payment-financial-platform renewals | — | — | — |
| `payment_transactions` | — | — | — | — | enterprise-payment-service | — |

**No new unclassified paid activation path beyond documented legacy/latent modules.**

---

## D2 Recommended Execution Order

### D2 Step 1 — P0: Block D1 bypass surfaces

| Field | Value |
|-------|-------|
| **Objective** | Eliminate active D1 entitlement bypass without changing D1 core |
| **Files** | `server.js` (conditional mount), `payment-financial-platform.js` |
| **Risk** | Low if guard-only |
| **Dependencies** | None |
| **Tests** | Extend D1 suite TEST 40-style guard for process-renewals; run 4-suite regression |
| **Outcome** | `POST /api/billing/process-renewals` unreachable in production; pf routes behind `ENABLE_LEGACY_FINANCIAL_PLATFORM=false` |

### D2 Step 2 — P0: Fix billing-api authentication

| Field | Value |
|-------|-------|
| **Objective** | Parse JWT on billing-api; protect admin stats |
| **Files** | `billing-api.js` only (add middleware import — not D1 frozen behavior) |
| **Risk** | Medium — may expose previously broken routes |
| **Dependencies** | Step 1 |
| **Tests** | New billing-api auth tests; billing-dashboard manual QA |
| **Outcome** | Bearer tokens work; admin stats require admin role |

### D2 Step 3 — P1: Enterprise payment path hardening

| Field | Value |
|-------|-------|
| **Objective** | Stop auto-complete on create/verify for `payment_transactions`; gate or sandbox |
| **Files** | `enterprise-payment-service.js`, `payment-routes.js`, `payment-job.js` |
| **Risk** | High — wallet flows may depend on current behavior |
| **Dependencies** | Step 2 |
| **Tests** | Enterprise payment tests; wallet-dashboard regression |
| **Outcome** | Enterprise path requires provider proof or explicit sandbox flag |

### D2 Step 4 — P1: Production provider guard

| Field | Value |
|-------|-------|
| **Objective** | Add `@stripe/stripe-node`; fail startup in production if mock mode; fix Stripe mock webhook |
| **Files** | `package.json`, `stripe-provider.js`, startup validator in `server.js` |
| **Risk** | Medium |
| **Dependencies** | Credentials in env |
| **Tests** | tier1-stripe-webhook-tests; payment-integration 69-suite |
| **Outcome** | Production cannot boot without real provider config |

### D2 Step 5 — P2: Schema reconciliation (Phase C)

| Field | Value |
|-------|-------|
| **Objective** | Add missing columns via reconcile script (no D1 behavior change) |
| **Files** | `payment-schema-reconcile.js`, new migration |
| **Columns** | `subscriptions.canceled_reason`, `subscription_plans.currency`, `subscription_plans.provider_price_id` |
| **Risk** | Low additive |
| **Dependencies** | Step 4 |
| **Tests** | Schema tests; subscription-billing cancel path |
| **Outcome** | Runtime SQL matches live schema |

### D2 Step 6 — P2: Unify subscription data model

| Field | Value |
|-------|-------|
| **Objective** | Stop writing `user_subscriptions`; align cancel/history to `subscriptions` |
| **Files** | `subscription-monetization-service.js`, subscription route modules |
| **Risk** | Medium — data migration may be needed |
| **Dependencies** | Step 5 |
| **Tests** | subscription-tests; D1 ownership tests |
| **Outcome** | Single source of truth for entitlements |

### D2 Step 7 — P2: Deprecate monetization-engine payment bypass

| Field | Value |
|-------|-------|
| **Objective** | Disable or redirect `POST /api/billing/payments` to D1 verify |
| **Files** | `monetization-engine.js` |
| **Risk** | Medium |
| **Dependencies** | Step 6 |
| **Tests** | monetization-engine.test.js rewrite |
| **Outcome** | No invoice-paid-without-provider path |

### D2 Step 8 — P2: Wire operational jobs

| Field | Value |
|-------|-------|
| **Objective** | Cron: expiration engine, renewal pending (initiateRenewal not extend), abandoned checkout TTL |
| **Files** | `server.js`, `subscription-expiration-engine.js`, new cleanup job |
| **Risk** | Medium |
| **Dependencies** | Steps 5-7 |
| **Tests** | Job integration tests |
| **Outcome** | Subscriptions expire; renewals follow D1 |

### D2 Step 9 — P2: Hard-disable latent bypass code

| Field | Value |
|-------|-------|
| **Objective** | `subscription-billing.createSubscription/processRenewal/runRenewalJob` throw; document only |
| **Files** | `subscription-billing.js`, `payment-service.js` exports audit |
| **Risk** | Low |
| **Dependencies** | Step 8 |
| **Tests** | D1 suite unchanged PASS |
| **Outcome** | No programmatic D1 bypass |

### D2 Step 10 — P3: Frontend D1 integration

| Field | Value |
|-------|-------|
| **Objective** | Fix `subscription.html` → `POST /api/subscriptions/create`; add verify/poll + return URLs |
| **Files** | `subscription.html`, new `payment-success.html` / callback handler |
| **Risk** | Medium UX |
| **Dependencies** | Steps 1-2 |
| **Tests** | Manual E2E; optional Playwright |
| **Outcome** | End users can complete paid checkout |

### D2 Step 11 — P3: Mobile subscription client

| Field | Value |
|-------|-------|
| **Objective** | Subscription API module in mobile-app |
| **Files** | `mobile-app/src/services/` |
| **Risk** | Medium |
| **Dependencies** | Step 10 |
| **Tests** | Mobile integration tests |
| **Outcome** | Parity with web checkout |

### D2 Step 12 — P4: Route consolidation & cleanup

| Field | Value |
|-------|-------|
| **Objective** | Remove shadowed routes; document canonical API map; fix admin SQL columns |
| **Files** | `billing-api.js`, `server.js` comments, API docs |
| **Risk** | Low |
| **Dependencies** | Steps 1-11 |
| **Tests** | Full regression |
| **Outcome** | Single canonical route per operation |

### D2 Step 13 — P4: Test hardening

| Field | Value |
|-------|-------|
| **Objective** | Fix monetization test isolation; add billing-api auth tests; add pf bypass rejection test |
| **Files** | `test/*` |
| **Risk** | Low |
| **Dependencies** | Steps 1-3 |
| **Tests** | Self |
| **Outcome** | CI catches D2 regressions |

---

## Appendix A — Files inspected

- `server.js`, `db.js`, `package.json`, `.env.example`
- `src/payments/*`, `src/modules/payment/*`, `src/modules/subscription/*`
- `billing-api.js`, `monetization-engine.js`, `payment-financial-platform.js`
- `enterprise-payment-service.js`, `subscription-monetization-service.js`
- `subscription-expiration-engine.js`, `infrastructure/jobs/payment-job.js`
- `subscription.html`, `billing-dashboard.html`, `wallet-dashboard.html`, `pricing.html`
- `test/subscription-payment-flow-tests.js`, `test/payment-integration-tests.js`
- Live schema on `adsmarket.db`

## Appendix B — Immediate action required before any D2 code

**CRITICAL vulnerability actively bypassing D1:** `POST /api/billing/process-renewals` in `payment-financial-platform.js` extends canonical `subscriptions.end_date` with no authentication and no payment. **Recommend D2 Step 1 as first implementation priority after report approval.**

---

*Discovery complete. No code changes made. D1 remains frozen. STOP.*
