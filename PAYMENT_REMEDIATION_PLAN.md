# PHASE 9.1A — Payment Domain Remediation Plan

**Status:** AUDIT & PLANNING ONLY — No code, database, route, or migration changes made.
**Date:** 2026-08-10

---

## 1. DUPLICATE ROUTE RESOLUTION

| Route | Impl 1 | Impl 2 | Active | Canonical |
|-------|--------|--------|--------|-----------|
| `/api/payments/create` | payment-service | enterprise-payment-service | payment-service | **enterprise-payment-service** |
| `/api/payments/refund` | payment-service | enterprise-payment-service | payment-service | **enterprise-payment-service** |
| `/api/subscription/subscribe` | server.js | `/api/subscribe` | subscription/subscribe | **subscription-monetization-service** |
| `/api/subscription/cancel` | server.js | `/api/cancel-subscription` | subscription/cancel | **subscription-monetization-service** |

**Action:** Keep enterprise-payment-service + subscription-monetization-service as canonical. Remove shadowed implementations.

## 2. WALLET SECURITY

| Flow | Issue | Risk |
|------|-------|------|
| Deposit | No amount validation | MEDIUM |
| Withdraw | **No balance check** | **HIGH** |
| Transfer | No balance/recipient check | **HIGH** |
| All | No atomicity | **HIGH** |

**Fix:** Use atomic `UPDATE wallets SET balance = balance - ? WHERE user_id = ? AND balance >= ?` (check changes===1). Wrap transfer in transaction.

## 3. OWNERSHIP CHECKS MISSING

- `/api/invoices/:id/pay` — add `WHERE id=$1 AND user_id=$2`
- `/api/payment-methods/:id` DELETE — add ownership
- `/api/payment-methods/:id/default` — add ownership
- `/api/recurring-billing/:id/cancel` — add ownership

## 4. SUBSCRIPTION LIFECYCLE

| Step | Status |
|------|--------|
| Create | Duplicate (subscribe + /api/subscribe) |
| Renew | OK (extends end_date) |
| Cancel | Duplicate (cancel + /api/cancel-subscription) |
| **Expire** | **MISSING — CRITICAL** |

**Fix:** Add daily cron: `UPDATE subscriptions SET status='expired' WHERE end_date < now AND status='active'` + downgrade to free.

## 5. REVENUE CONSISTENCY

- `/api/admin/finance` — direct SQL (REFERENCE)
- `/api/finance/analytics` — service method (**CANONICAL**)

**Fix:** Use getFinancialAnalytics() as single source.

## 6. CANONICAL SERVICE MATRIX

| Domain | Owner |
|--------|-------|
| Payments | enterprise-payment-service |
| Subscriptions | subscription-monetization-service |
| Billing | billing-api |
| Invoices | enterprise-payment-service |
| Wallet | enterprise-payment-service |
| Revenue | enterprise-payment-service |
| Refunds | enterprise-payment-service |
| Coupons | subscription-monetization-service |

**Note:** payment-service.js is LEGACY — superseded by enterprise-payment-service.

## 7. EXTRACTION BLOCKING MATRIX

| Subsystem | Status | Blocker |
|-----------|--------|---------|
| Subscription | **BLOCKED** | Duplicates + no expiration |
| Payment | **BLOCKED** | Duplicates + wallet security |
| Wallet | **BLOCKED** | No balance validation |
| Invoice | **READY** | (after ownership) |
| Payment methods | **PARTIALLY READY** | Ownership |
| Recurring billing | **PARTIALLY READY** | Ownership |
| Vendor payouts | **READY** | None |
| Revenue | **PARTIALLY READY** | Duplicate logic |
| Coupons | **READY** | None |

## 8. FINAL RECOMMENDATION

### Verdict: **NO-GO** for immediate extraction

**Mandatory steps:**
1. De-dup payment routes (keep enterprise-payment-service)
2. De-dup subscription routes (keep subscription-monetization-service)
3. Fix wallet security (balance guard, atomic UPDATE)
4. Add ownership checks (invoices, payment-methods, recurring-billing)
5. Add subscription expiration cron
6. Unify revenue (getFinancialAnalytics)
7. Deprecate payment-service.js

**After remediation:** ~40 routes, ~1,030 lines → `src/modules/payment/` (11 files).

**Effort:** Remediation 2-3 days. Extraction 2-3 days.

---

*End of Phase 9.1A — no code, database, route, or migration changes were made.*