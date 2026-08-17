# D2 Step 9.2 — PF Webhook Hardening Report

**Date:** 2026-08-16  
**Scope:** D2 Step 9.2 only — payment-financial-platform unsigned webhook elimination

---

## 1. Baseline

Before Step 9.2:

| Metric | Result |
|--------|--------|
| Security aggregate (through Step 9.1) | **423/423 PASS** |
| D2 Step 9.1 enterprise refund | **18/18 PASS** |
| Commerce platform | **560/560 PASS** |
| All 15 prior regression suites | **PASS** |

After Step 9.2:

| Metric | Result |
|--------|--------|
| D2 Step 9.2 PF webhook suite | **18/18 PASS** |
| Security aggregate | **441/441 PASS** (423 + 18) |
| Commerce platform | **560/560 PASS** |
| All 15 prior regression suites | **PASS** |

---

## 2. Exact Vulnerability

**Route:** `POST /api/payments/webhook` (payment-financial-platform router)

**Behavior before fix:**
- No authentication
- No cryptographic signature verification
- Accepted client JSON `{ event_type, payload: { reference } }`
- Directly executed:
  - `UPDATE pf_payment_transactions SET status='completed'` on `payment_succeeded`
  - Ledger entries via `recordLedger()`
  - Refund/failed transitions on other event types

**Impact:** Any HTTP client knowing a valid `reference` could forge settlement of PF sandbox transactions and ledger balances.

---

## 3. Exact Webhook Routes

| Route | Status after 9.2 |
|-------|------------------|
| `POST /api/payments/webhook` | **403 fail-closed** — unsigned settlement disabled |
| `POST /api/payments/webhook/pf/:provider` | **Secure canonical PF webhook** (mounted before JSON parser) |

Supported providers: `stripe`, `paypal`, `cmi`

D1 canonical webhooks unchanged: `/api/payments/webhook/{stripe,paypal,cmi}` via `webhook-handler.js` (frozen).

---

## 4. Provider Verification Mechanism

Reuses existing provider abstraction (`createPaymentProvider`) **without modifying frozen provider files**.

**Stripe (primary PF path):**
- When `STRIPE_WEBHOOK_SECRET` is set: PF-layer **HMAC-SHA256** verification (Stripe `t=...,v1=...` header format) in `verifyStripeWebhookHmac()`
- Bypasses provider mock-mode JSON-only acceptance when secret is configured
- Production fail-closed: missing `STRIPE_WEBHOOK_SECRET` in production → rejection via `provider-production-guard.isProductionRuntime()`

**PayPal / CMI:**
- Delegate to existing `providerInstance.verifyWebhookSignature()` (mock/live behavior unchanged)
- Post-verification: **gateway match** enforced (`txn.gateway === provider`)

Signature headers (same as D1 webhook-handler):
| Provider | Header |
|----------|--------|
| stripe | `stripe-signature` |
| paypal | `paypal-transmission-sig` |
| cmi | `signature` |

---

## 5. Raw-Body Handling

PF router mounted **before** `express.json()` in `server.js` (same pattern as D1 webhooks):

```javascript
app.use('/api/payments/webhook/pf', paymentFinancialPlatform.pfWebhookRouter);
```

`pfWebhookRouter` uses route-level `express.raw({ type: 'application/json' })` middleware so signature verification uses the exact request bytes.

Legacy `POST /api/payments/webhook` remains on JSON-parsed router but **cannot mutate state** (403 only).

---

## 6. Signature Verification Flow

```
Raw body + headers
    ↓
extractWebhookSignature(provider, headers)
    ↓
verifyPfWebhookPayload(provider, rawBody, signature)
    ↓ (stripe + secret → HMAC; else → provider.verifyWebhookSignature)
Parsed verified event
    ↓
event_id required
    ↓
claimPfWebhookEvent → webhook_events (scoped id: pf:{provider}:{eventId})
    ↓
reference + gateway + amount validation
    ↓
atomic settlement with terminal guards
```

---

## 7. Event / Replay Protection

- Reuses existing **`webhook_events`** table (no schema migration)
- Scoped event ID: `pf:{provider}:{eventId}`
- `INSERT OR IGNORE` claim with `status='processing'`
- Duplicate delivery → `already_processed` (HTTP 200, no duplicate settlement)
- Audit log in existing **`payment_webhooks`** table after successful processing

---

## 8. Provider Reference Validation

After cryptographic verification:

| Check | Rejection |
|-------|-----------|
| `payload.reference` (or mapped fields) present | 400 |
| `pf_payment_transactions.reference` exists | 404 |
| `txn.gateway === provider` | 400 |
| Event amount vs local amount (when provided) | 400 |
| Event type in allowlist | 400 |

Settlement event types: `payment_succeeded`, `payment_failed`, `refund_created`  
Ack-only (no financial mutation): `subscription_renewed`, `chargeback_created`

---

## 9. Database Mutation Protection

**Tables affected by secure PF webhook only:**
- `pf_payment_transactions` (status transitions)
- `pf_ledger_entries` (on first completion only)
- `webhook_events` (idempotency)
- `payment_webhooks` (audit)

**Not mutated:** `payments`, `invoices`, `wallets`, `subscriptions`, canonical D1 tables

**Rejected webhooks:** zero mutation (verified by tests inspecting SQLite state)

---

## 10. Terminal-State Protection

| Transition | Guard |
|------------|-------|
| pending → completed | `WHERE status='pending'` |
| pending → failed | `WHERE status='pending'` |
| completed → refunded | `WHERE status='completed'` |
| failed → completed | **Rejected** (409) |
| completed → completed | Idempotent (`already_settled`) |
| refunded → refunded | Idempotent on `refund_created` replay |

---

## 11. Files Modified

| File | Change |
|------|--------|
| `payment-financial-platform.js` | Secure `pfWebhookRouter`, verification helpers, legacy endpoint 403, exports |
| `server.js` | Mount `pfWebhookRouter` before JSON parser |

---

## 12. Files Added

| File | Purpose |
|------|---------|
| `test/d2-step9-2-pf-webhook-security-tests.js` | 18 security tests |
| `D2_STEP9_2_PF_WEBHOOK_HARDENING_REPORT.md` | This report |

---

## 13. Files Not Modified

- `src/payments/webhook-handler.js` (D1 frozen)
- `src/payments/subscription-checkout.js` (D1 frozen)
- `src/modules/payment/payment-helpers.js` (D1 frozen)
- `payment-service.js` (D1 frozen)
- Provider implementation files (`stripe-provider.js`, etc.)
- D2 Steps 1–8 logic
- D2 Step 9.1 enterprise refund logic
- Database schema / migrations
- Existing test files (including `payment-financial-platform.test.js`)

---

## 14. Tests Added

**`test/d2-step9-2-pf-webhook-security-tests.js`** — **18/18 PASS**

Covers: unsigned legacy rejection, missing/invalid/malformed signatures, valid signature settlement, forged reference, provider mismatch, amount mismatch, invalid event type, idempotency, replay, terminal state protection, no-mutation on reject, D1 webhook smoke, Step 9.1 refund smoke.

All negative tests assert **SQLite state**, not only HTTP codes.

---

## 15. Full Regression Results

| Suite | Result |
|-------|--------|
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

## 16. Remaining D2 Step 9 Risks

| Step | Item |
|------|------|
| 9.3 | `payment-job.js` direct status mutations |
| 9.4 | `subscription-expiration-engine.js` not wired |
| 9.5 | Wallet withdraw SQL column drift |
| 9.6 | `user_subscriptions` vs `subscriptions` cancel drift |
| 9.7 | Recurring billing schedule without settlement |
| 9.8 | Monetization refund/boost without provider |
| 9.9 | billing-api shadow route cleanup |
| 9.10 | D1 `payment-service.refundPayment()` DB-before-provider |

---

## 17. Security Conclusion

The CRITICAL unsigned PF webhook settlement path is **eliminated**. Financial state transitions on `pf_payment_transactions` now require **cryptographic provider verification**, **event idempotency**, **reference/gateway/amount validation**, and **terminal-state SQL guards**. The legacy endpoint fails closed with 403. D1 and Step 9.1 behavior remain intact.

**D2 STEP 9.2 — COMPLETE**

**D2 STEP 9.3 — NOT STARTED**
