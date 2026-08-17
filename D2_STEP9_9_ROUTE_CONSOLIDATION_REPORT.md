# D2 Step 9.9 — Billing Route Shadowing & Legacy Route Cleanup Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–9.8 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.8) | **582/582 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Complete Route Inventory (Financial)

| Method | Path | Winning Handler (server.js order) | Class |
|--------|------|-----------------------------------|-------|
| POST | `/api/subscriptions/create` | subscription-routes.js | **A** canonical |
| POST | `/api/subscriptions/renew` | subscription-routes.js | **A** canonical |
| POST | `/api/subscriptions/cancel` | subscription-routes.js | **A** canonical |
| POST | `/api/subscriptions/upgrade` | billing-api.js | **B** safe alias |
| GET | `/api/subscriptions/my-plan` | subscription-routes.js | **D** read-only |
| POST | `/api/billing/create-checkout` | billing-api.js | **B** → initiateCheckout |
| POST | `/api/billing/renew` | billing-api.js | **B** → initiateRenewal |
| POST | `/api/billing/subscribe` | monetization-engine.js | **B** → initiateCheckout |
| POST | `/api/subscription/subscribe` | payment/subscription-routes.js | **B** → initiateCheckout |
| POST | `/api/renew-subscription` | payment/subscription-routes.js | **B** → initiateRenewal |
| POST | `/api/subscribe` | subscription-routes.js | **F** 410 LEGACY_SUBSCRIBE_DISABLED |
| POST | `/api/billing/process-renewals` | payment-financial-platform.js | **F** 410 LEGACY_RENEWAL_DISABLED |
| POST | `/api/payments/verify` | payment-routes.js | **A** → confirmFromProvider |
| POST | `/api/payments/refund` | payment-routes.js | **A** Step 9.1 |
| POST | `/api/billing/refunds` | monetization-engine.js | **A** Step 9.8 |
| POST | `/api/billing/boosts` | monetization-engine.js | **A** Step 9.8 |
| POST | `/api/billing/cancel` | monetization-engine.js | **B** → cancelSubscription |

## 3. Canonical Route Map

| Operation | Canonical Route | Service |
|-----------|-----------------|---------|
| Checkout | `POST /api/subscriptions/create` | `initiateCheckout()` → `confirmFromProvider()` |
| Renewal | `POST /api/subscriptions/renew` | `initiateRenewal()` → `confirmFromProvider()` |
| Cancel | `POST /api/subscriptions/cancel` | `subscriptionMonetizationService.cancelSubscription()` |
| Upgrade | `POST /api/subscriptions/upgrade` | `initiateCheckout({ upgrade })` |
| Refund (enterprise) | `POST /api/payments/refund` | `enterprisePaymentService.refundPayment()` |
| Refund (monetization) | `POST /api/billing/refunds` | `monetizationFinancialService.refundMonetizationPayment()` |
| Boost | `POST /api/billing/boosts` + `/confirm` | Step 9.8 provider-gated |

## 4. Duplicate/Shadowed Routes

| Path | Shadowed Handler | Reason Unreachable | Action |
|------|------------------|-------------------|--------|
| `POST /api/subscriptions/create` | billing-api.js | subscriptionRoutes @303 before billingApi @459 | Kept as safe alias (standalone billing-api) |
| `POST /api/subscriptions/cancel` | billing-api.js | Removed — was duplicate implementation | **Removed** |
| `GET /api/subscriptions/my-plan` | billing-api.js | subscription-routes wins | **Removed** |
| `POST /api/billing/cancel` | billing-api.js | monetization-engine @373 wins | **Removed** |
| `POST /api/refunds` | payment-financial-platform.js | refund-routes @317 wins | Unchanged (already shadowed) |

## 5. Legacy Routes

| Route | Status | Response |
|-------|--------|----------|
| `POST /api/subscribe` | **Disabled** | 410 `LEGACY_SUBSCRIBE_DISABLED` → use `/api/subscriptions/create` |
| `POST /api/billing/process-renewals` | **Disabled** | 410 `LEGACY_RENEWAL_DISABLED` (unchanged) |
| `POST /api/billing/webhook` (unsigned activation) | **Fail-closed** | 403 (unchanged from Step 8) |
| server.js comment blocks for removed routes | Documentation only | No live handlers |

## 6. Authentication Status

- All financial mutation routes require JWT via `auth` middleware.
- `POST /api/subscribe` requires auth but returns 410 (prevents anonymous probing as success).
- Public: `GET /api/billing/payment-methods`, provider webhooks with signature verification.

## 7. Authorization Status

- Canonical routes use `req.user.id` exclusively for identity.
- `subscription-routes.js` rejects client `user_id`/`userId`/`account_id`/`owner_id` overrides with 400.
- billing-api aliases ignore client identity fields (never use them; Step 2 compatibility).
- Admin: `GET /api/billing/admin/stats` requires `requireRole("admin")`.

## 8. Financial Mutation Audit

| Route | Direct completed/paid/refunded? | Wallet credit? | end_date extension? |
|-------|--------------------------------|----------------|----------------------|
| `/api/subscriptions/create` | No — pending only | No | No |
| `/api/billing/create-checkout` | No — delegates initiateCheckout | No | No |
| `/api/subscriptions/renew` | No — pending only | No | No |
| `/api/billing/renew` | No — delegates initiateRenewal | No | No |
| `/api/billing/process-renewals` | **Blocked 410** | No | No |
| `/api/subscribe` | **Blocked 410** | No | No |

## 9. Frontend Dead-Route Audit

| File | Before | After |
|------|--------|-------|
| `subscription.html` | Already canonical `/api/subscriptions/create` | No change |
| `billing-dashboard.html` | `/api/billing/renew`, `/api/billing/cancel` | **Migrated** to `/api/subscriptions/renew`, `/api/subscriptions/cancel` |
| All HTML | No `/api/subscribe` fetch | Verified |
| All HTML | No `process-renewals` fetch | Verified |

## 10. Files Modified

| File | Change |
|------|--------|
| `src/routes/billing-route-registry.js` | **NEW** — route inventory & shadowing documentation |
| `src/modules/subscription/subscription-routes.js` | 410 `/api/subscribe`, identity override rejection |
| `billing-api.js` | Removed shadowed cancel/my-plan/create duplicates; kept safe aliases |
| `monetization-engine.js` | `/api/billing/cancel` delegates to `cancelSubscription()` |
| `billing-dashboard.html` | Canonical renew/cancel paths + checkout_url fix |
| `test/d2-step9-9-route-consolidation-tests.js` | **NEW** — 32 tests |

## 11. Functions Modified

| Function | File |
|----------|------|
| `rejectClientIdentityOverride()` | subscription-routes.js (new) |
| `POST /subscribe` handler | subscription-routes.js (new 410) |
| `POST /billing/cancel` handler | monetization-engine.js (delegates cancelSubscription) |
| Shadowed route handlers | billing-api.js (removed) |

## 12. Routes Modified

| Route | Change |
|-------|--------|
| `POST /api/subscribe` | **NEW** 410 disabled |
| `POST /api/subscriptions/create` (canonical) | Rejects client identity override |
| `POST /api/subscriptions/renew` (canonical) | Rejects client identity override |
| `POST /api/billing/cancel` (monetization) | Delegates to canonical cancelSubscription |
| `POST /api/subscriptions/cancel` (billing-api) | **Removed** (shadowed) |
| `GET /api/subscriptions/my-plan` (billing-api) | **Removed** (shadowed) |
| `POST /api/billing/cancel` (billing-api) | **Removed** (shadowed) |

## 13. Before/After Route Behavior

**Before:** Multiple duplicate handlers with independent SQL for cancel/my-plan; `/api/subscribe` had no handler (404); billing-dashboard used non-canonical billing paths; shadowed billing-api cancel used different semantics.

**After:** One canonical handler per operation wins via registration order; legacy `/api/subscribe` returns deterministic 410; billing-dashboard uses canonical paths; removed shadowed duplicates that could diverge if registration order changed.

## 14. Test Results

**File:** `test/d2-step9-9-route-consolidation-tests.js`

| Section | Tests |
|---------|-------|
| A — Route discovery | 7 |
| B — Authentication | 5 |
| C — Checkout | 3 |
| D — Renewal | 5 |
| E — Route shadowing | 4 |
| F — Frontend | 4 |
| G — Regression | 4 |
| **Total** | **32/32 PASS** |

## 15. Full Regression

| Suite | Result |
|-------|--------|
| All 23 D2/D1/commerce suites | **PASS** |
| d2-step9-9-route-consolidation-tests.js | **32/32** |
| commerce-platform-tests.js | **560/560** |

**D2 security aggregate (Steps 1–9.9): 614/614 PASS** (582 + 32)

## 16. Remaining Risks

| Risk | Severity | Notes |
|------|----------|-------|
| PF `/api/refunds` unsafe handler still in code (shadowed) | LOW | refund-routes wins; consider 410 in future cleanup |
| Multiple plan-listing GET routes | LOW | Read-only; not financial mutation |
| billing-api create alias exists but shadowed | LOW | Documented in registry; same initiateCheckout |

## 17. Files Not Modified

- `src/payments/subscription-checkout.js` (D1 frozen)
- `src/payments/webhook-handler.js` (D1 frozen)
- `payment-service.js` (D1 frozen)
- Provider implementations
- D2 Steps 9.1–9.8 implementation files (except monetization cancel delegate)
- Previous D2 test suites

## 18. D1 Compatibility

- `initiateCheckout`, `initiateRenewal`, `confirmFromProvider` unchanged.
- Webhook signature verification unchanged.
- D1 payment verify flow intact (Step 9.9 TEST 29).

## 19. D2 Steps 1–9.8 Compatibility

All prior suites remain green including Step 9.8 monetization refund/boost (614 total step tests across suites).

---

**D2 STEP 9.9 — COMPLETE**

**D2 STEP 10 — NOT STARTED**
