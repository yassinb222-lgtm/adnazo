# PHASE 9.1 — Payment Domain Audit

**Status:** AUDIT ONLY — No code, database, route, table, file, or migration changes made.
**Date:** 2026-08-10
**Scope:** Complete audit of the Payment domain before extraction.

---

## 1. FULL ROUTE INVENTORY

### Payments
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/payments/create` | POST | server.js (x2) | auth | User |
| `/api/payments/verify` | POST | server.js | auth | User |
| `/api/payments/cancel` | POST | server.js | auth | User |
| `/api/payments/refund` | POST | server.js (x2) | auth | User |
| `/api/payments` | GET | server.js | auth | User |
| `/api/payments/my` | GET | server.js | auth | User |
| `/api/admin/payments` | GET | server.js | admin | Admin |

### Subscriptions
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/subscription/subscribe` | POST | server.js | auth | User |
| `/api/subscription/cancel` | POST | server.js | auth | User |
| `/api/subscribe` | POST | server.js | auth | User |
| `/api/cancel-subscription` | POST | server.js | auth | User |
| `/api/renew-subscription` | POST | server.js | auth | User |

### Invoices
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/invoices` | POST | server.js | auth | User |
| `/api/invoices/list` | GET | server.js | auth | User |
| `/api/invoices/:id/pay` | POST | server.js | auth | User |

### Refunds
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/refunds` | POST | server.js | auth | User (marketplace) |
| `/api/payments/refund` | POST | server.js | auth | User |

### Revenue
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/revenue-share` | POST | server.js | auth | User |
| `/api/finance/analytics` | GET | server.js | auth | User |
| `/api/admin/finance` | GET | server.js | admin | Admin |

### Coupons
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/coupons` | POST | server.js | admin | Admin |
| `/api/coupons` | GET | server.js | admin | Admin |

### Billing
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/recurring-billing` | POST | server.js | auth | User |
| `/api/recurring-billing` | GET | server.js | auth | User |
| `/api/recurring-billing/:id/cancel` | POST | server.js | auth | User |
| `/api/recurring-billing/process` | POST | server.js | admin | Admin |

### Wallet
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/wallet` | GET | server.js | auth | User |
| `/api/wallet/deposit` | POST | server.js | auth | User |
| `/api/wallet/withdraw` | POST | server.js | auth | User |
| `/api/wallet/transfer` | POST | server.js | auth | User |
| `/api/wallet/history` | GET | server.js | auth | User |

### Payment Methods
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/payment-methods` | GET | server.js | auth | User |
| `/api/payment-methods` | POST | server.js | auth | User |
| `/api/payment-methods/:id` | DELETE | server.js | auth | User |
| `/api/payment-methods/:id/default` | POST | server.js | auth | User |

### Vendor Payouts
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/vendor/payout` | POST | server.js | auth | User |
| `/api/vendor/payouts` | GET | server.js | auth | User |

### Financial Reporting
| Route | Method | Location | Auth | Type |
|-------|--------|----------|------|------|
| `/api/transactions` | GET | server.js | auth | User |
| `/api/currencies` | GET | server.js | - | Public |
| `/api/exchange-rates` | GET | server.js | - | Public |
| `/api/providers` | GET | server.js | - | Public |

**Total: ~40 payment-related routes, all inline in server.js.**

## 2. SERVICE INVENTORY

| Service | File | Purpose | Dependencies | Lines | Status |
|---------|------|---------|--------------|-------|--------|
| payment-service | payment-service.js | Core payment operations | pool | ~200 | ACTIVE |
| enterprise-payment-service | enterprise-payment-service.js | Enterprise payments, wallets, payouts | db, pool | ~500 | ACTIVE |
| billing-api | billing-api.js | Billing API | db | ~200 | ACTIVE |
| subscription-monetization-service | subscription-monetization-service.js | Subscriptions, coupons, featured ads | db | ~300 | ACTIVE |
| payment-financial-platform | payment-financial-platform.js | Financial platform | db | ~300 | ACTIVE |
| monetization-engine | monetization-engine.js | Monetization engine | db | ~300 | ACTIVE |

**Classification:** All ACTIVE. No DUPLICATE/LEGACY/DEAD services identified.

## 3. DATABASE AUDIT

| Table | Columns | Rows | Services | Routes | Status |
|-------|---------|------|----------|--------|--------|
| payments | id, user_id, subscription_id, amount, currency, payment_method, status, created_at | ~0 | payment-service | /api/payments* | ACTIVE |
| payment_transactions | id, user_id, amount, currency, provider, status, metadata | ~0 | enterprise-payment-service | /api/transactions | ACTIVE |
| invoices | id, user_id, amount, currency, description, status | ~0 | enterprise-payment-service | /api/invoices* | ACTIVE |
| subscriptions | id, user_id, plan_id, status, start_date, end_date | ~0 | subscription-monetization | /api/subscription* | ACTIVE |
| subscription_plans | id, name, price, duration_days, features | ~5 | subscription-monetization | /api/subscribe | ACTIVE |
| wallets | id, user_id, balance, currency | ~0 | enterprise-payment-service | /api/wallet* | ACTIVE |
| wallet_transactions | id, wallet_id, amount, type, description | ~0 | enterprise-payment-service | /api/wallet/history | ACTIVE |
| refunds | id, order_id, user_id, amount, reason, status | ~0 | enterprise-payment-service | /api/refunds | ACTIVE |
| financial_reports | id, report_type, report_data, generated_at | ~0 | enterprise-payment-service | /api/finance/analytics | ACTIVE |
| recurring_billing | id, user_id, plan_id, amount, cycle, status | ~0 | enterprise-payment-service | /api/recurring-billing* | ACTIVE |
| payment_methods | id, user_id, method_type, provider, last_four | ~0 | enterprise-payment-service | /api/payment-methods* | ACTIVE |
| vendor_payouts | id, vendor_id, amount, method, status | ~0 | enterprise-payment-service | /api/vendor/payout* | ACTIVE |
| revenue_shares | id, advertiser_id, transaction_id, amount, percent | ~0 | enterprise-payment-service | /api/revenue-share | ACTIVE |
| coupons | id, code, discount_type, discount_value, max_uses | ~0 | subscription-monetization | /api/coupons | ACTIVE |
| exchange_rates | id, from_currency, to_currency, rate | ~0 | enterprise-payment-service | /api/exchange-rates | ACTIVE |
| payment_providers | id, name, is_active | ~0 | enterprise-payment-service | /api/providers | ACTIVE |

**All tables ACTIVE. No DEPRECATED/UNUSED payment tables.**

## 4. DEPENDENCY GRAPH

```
Payments ←→ Subscriptions (payment.subscription_id)
Payments ←→ Users (payment.user_id)
Subscriptions ←→ Subscription Plans (subscription.plan_id)
Subscriptions ←→ Users (subscription.user_id)
Invoices ←→ Users (invoice.user_id)
Invoices ←→ Payments (invoice.payment_id)
Revenue ←→ Advertisers (revenue_share.advertiser_id)
Revenue ←→ Transactions (revenue_share.transaction_id)
Wallets ←→ Users (wallet.user_id)
Wallets ←→ Transactions (wallet_transactions.wallet_id)
Refunds ←→ Orders (refund.order_id) [marketplace]
Refunds ←→ Payments (refund.payment_id) [enterprise]
Coupons ←→ Subscriptions (coupon applied to subscription)
Featured Ads ←→ Subscriptions (subscription-monetization-service)
Verification ←→ Subscriptions (premium_verified flag)
Notifications ←→ Payments (createNotification on payment events)
```

**Tight coupling:** Payments ↔ Subscriptions ↔ Plans (core billing cycle). Revenue ↔ Advertisers ↔ Transactions (monetization).

## 5. REVENUE LOGIC AUDIT

| Revenue Endpoint | Service | Logic |
|------------------|---------|-------|
| `/api/revenue-share` | enterprise-payment-service.revenueShare() | Platform cut calculation |
| `/api/finance/analytics` | enterprise-payment-service.getFinancialAnalytics() | Revenue aggregation |
| `/api/admin/finance` | db.prepare SUM(amount) FROM payment_transactions | Direct SQL |
| `/api/payments` | payment-service | Payment records |

**Duplicates:** `/api/admin/finance` uses direct SQL while `/api/finance/analytics` uses service method — **DUPLICATE revenue calculation logic**.

## 6. SUBSCRIPTION LIFECYCLE AUDIT

| Lifecycle Step | Implementation | Location |
|----------------|---------------|----------|
| Plan creation | subscription_plans table + seed | migrations |
| Subscription creation | `/api/subscription/subscribe` + `/api/subscribe` | server.js (x2) |
| Renewal | `/api/renew-subscription` | server.js |
| Cancellation | `/api/subscription/cancel` + `/api/cancel-subscription` | server.js (x2) |
| Expiration | No explicit cron handler | **MISSING** |

**Competing implementations:**
- `/api/subscription/subscribe` vs `/api/subscribe` — **DUPLICATE** (same logic)
- `/api/subscription/cancel` vs `/api/cancel-subscription` — **DUPLICATE** (same logic)

## 7. SECURITY AUDIT

| Issue | Risk |
|-------|------|
| `/api/wallet/deposit` — no amount validation | **MEDIUM** |
| `/api/wallet/withdraw` — no amount validation, no balance check | **HIGH** |
| `/api/payments/refund` — any user can refund | **MEDIUM** |
| `/api/revenue-share` — any user can create revenue share | **MEDIUM** |
| `/api/admin/payments` — requireRole("admin") | LOW |
| `/api/admin/finance` — requireRole("admin") | LOW |
| `/api/recurring-billing/process` — requireRole("admin") | LOW |
| `/api/invoices/:id/pay` — no ownership check | **MEDIUM** |
| `/api/payment-methods/:id` DELETE — no ownership check | **MEDIUM** |
| `/api/vendor/payout` — no balance check | **MEDIUM** |

## 8. DUPLICATE LOGIC AUDIT

| Duplicate | Location 1 | Location 2 | Impact |
|-----------|-----------|-----------|--------|
| `/api/payments/create` | server.js (payment-service) | server.js (enterprise-payment-service) | **HIGH** |
| `/api/payments/refund` | server.js (payment-service) | server.js (enterprise-payment-service) | **HIGH** |
| `/api/subscription/subscribe` | server.js | `/api/subscribe` server.js | **HIGH** |
| `/api/subscription/cancel` | server.js | `/api/cancel-subscription` server.js | **HIGH** |
| Revenue calculation | `/api/admin/finance` (SQL) | `/api/finance/analytics` (service) | **MEDIUM** |

## 9. EXTRACTION READINESS ASSESSMENT

| Component | Classification | Routes | Lines |
|-----------|---------------|--------|-------|
| Payment routes (create/verify/cancel/refund) | **PARTIALLY READY** | 7 | ~200 |
| Subscription routes | **PARTIALLY READY** | 5 | ~250 |
| Invoice routes | **READY** | 3 | ~80 |
| Wallet routes | **PARTIALLY READY** | 5 | ~120 |
| Payment methods | **READY** | 4 | ~100 |
| Recurring billing | **READY** | 4 | ~100 |
| Vendor payouts | **READY** | 2 | ~50 |
| Revenue/finance | **PARTIALLY READY** | 3 | ~80 |
| Coupons | **READY** | 2 | ~50 |
| **Total** | | **~40** | **~1,030** |

**Blockers:** Duplicate payment/subscription routes need de-dup before extraction. Wallet security needs hardening.

## 10. RISK ASSESSMENT

| Risk | Severity | Mitigation |
|------|----------|-----------|
| Duplicate payment routes (2 implementations) | **HIGH** | De-dup before extraction |
| Wallet withdraw without balance check | **HIGH** | Add balance validation |
| Refund without ownership check | **MEDIUM** | Add ownership validation |
| Revenue share without authorization | **MEDIUM** | Add role check |
| Subscription duplicate routes | **MEDIUM** | De-dup |
| Missing expiration handling | **MEDIUM** | Add cron job |

**Extraction difficulty: MEDIUM** — requires de-dup and security hardening first.

## 11. PROPOSED MODULE STRUCTURE

```
src/modules/payment/
├── payment-routes.js        (create/verify/cancel/refund)
├── invoice-routes.js        (invoices CRUD + pay)
├── revenue-routes.js        (revenue-share, finance analytics)
├── subscription-routes.js   (subscribe, renew, cancel)
├── wallet-routes.js         (wallet, deposit, withdraw, transfer)
├── payment-methods-routes.js (payment methods CRUD)
├── recurring-billing-routes.js (recurring billing)
├── vendor-payout-routes.js  (vendor payouts)
├── coupon-routes.js         (coupons)
├── payment-helpers.js       (shared payment utilities)
└── index.js                 (aggregator)
```

## 12. FINAL VERDICT

| Score | Value |
|-------|-------|
| **Payment Health Score** | **65/100** |
| **Extraction Readiness Score** | **70/100** |
| **Security Score** | **60/100** |

### Final Status: **PARTIALLY READY**

**Required before extraction:**
1. De-dup `/api/payments/create` and `/api/payments/refund` (payment-service vs enterprise-payment-service)
2. De-dup `/api/subscription/subscribe` vs `/api/subscribe`
3. De-dup `/api/subscription/cancel` vs `/api/cancel-subscription`
4. Add wallet balance validation
5. Add ownership checks on invoices, payment methods, refunds
6. Add subscription expiration handling

**Estimated extractable: ~40 routes, ~1,030 lines.**

---

*End of Phase 9.1 Payment Domain Audit — no code, database, route, table, file, or migration changes were made.*