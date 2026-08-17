# Monetization & Business Ecosystem Architecture — V2 (PRODUCTION-GRADE)

**Version:** 2.0
**Date:** 2026-08-09
**Status:** Pending approval — incorporates all 12 review improvements.

---

## 1. Overview
Production-grade monetization engine supporting Individuals, Professionals, Businesses, Enterprises: entitlement-based subscriptions, featured ads, billing, business/enterprise accounts, ad boosts, revenue analytics, multi-gateway payments, and financial security. All v1 features remain in force.

---

## 2. Entitlement Engine (NEW)

Do not read plan limits directly from `subscription_plans`. Use a feature-key entitlement model.

### `entitlements`
```sql
CREATE TABLE entitlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL,
  feature_key TEXT NOT NULL,   -- max_ads | max_storage | max_team_members | max_featured_ads | api_access | analytics_access | verification_level
  feature_value TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(plan_id, feature_key)
);
```
**Benefit:** New features added via `feature_key` rows — no schema changes.

### Entitlement resolution
```
getEntitlement(userId, featureKey):
  plan = getActivePlan(userId)
  return entitlements[plan_id][feature_key]
```

---

## 3. Subscription History (NEW)

### `subscription_history`
```sql
CREATE TABLE subscription_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  old_plan_id INTEGER,
  new_plan_id INTEGER NOT NULL,
  change_type TEXT NOT NULL,   -- upgrade | downgrade | renewal | cancel | create
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_sub_hist_user ON subscription_history(user_id);
```
**Rule:** Every plan change is recorded. Never lost.

---

## 4. Billing Audit Logs (NEW)

### `billing_audit_logs`
```sql
CREATE TABLE billing_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,   -- INVOICE_CREATED | PAYMENT_ATTEMPT | PAYMENT_SUCCEEDED | PAYMENT_FAILED | REFUND_ISSUED | COUPON_APPLIED
  invoice_id INTEGER,
  payment_id INTEGER,
  metadata_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_billing_audit_user ON billing_audit_logs(user_id);
```

---

## 5. Invoice Immutability (NEW)

### `invoices` additions
- `invoice_hash` TEXT — SHA-256 hash of invoice contents (line items, amounts, tax) for integrity verification.
- `status_history_json` TEXT — ordered array of status transitions.

**Rule:** Invoices are immutable after issuance. Any correction creates a new invoice (credit note / reversal). `invoice_hash` verifies no tampering.

---

## 6. Recurring Billing Engine (NEW)

### Event-driven workflow
```
SubscriptionCreated → RenewalPending → RenewalSucceeded → (next cycle)
                                          ↘ RenewalFailed → Retry → SubscriptionExpired
```

### Domain events
- `SubscriptionCreated`
- `RenewalPending`
- `RenewalSucceeded`
- `RenewalFailed`
- `SubscriptionExpired`

Emitted to the event bus (Notifications, Analytics, Payments). A cron checks due subscriptions and triggers renewal.

---

## 7. Revenue Tables (NEW)

Replace single `revenue_metrics` with event-sourced analytics tables:

### `subscription_events`
`id, user_id, event_type, plan_id, amount, currency, created_at`

### `payment_events`
`id, user_id, event_type (payment|refund|chargeback), payment_id, amount, currency, gateway, created_at`

### `revenue_snapshots`
`id, period, mrr, arr, active_subscriptions, new_subscriptions, cancelled_subscriptions, conversion_rate, churn_rate, created_at`

Used for historical analytics and forecasting.

---

## 8. Featured Ads Auction Model (NEW)

Support **two monetization modes** — do not lock in one:

| Mode | Description |
|------|-------------|
| **Fixed Price** | Publisher sets a fixed price per placement/duration |
| **Auction Based** | Advertisers bid; highest bidder wins placement |

### `ad_placements` additions
- `pricing_model` TEXT (fixed | auction)
- `bid_amount` REAL
- `winning_bid` REAL

**Future-proof:** Both models supported simultaneously; new models added without redesign.

---

## 9. Affiliate System (Future-ready, architecture only)

### Tables (designed, not implemented)
- `referrals` — id, referrer_id, referred_user_id, status, created_at
- `affiliate_commissions` — id, affiliate_id, referral_id, amount, currency, status
- `affiliate_payouts` — id, affiliate_id, amount, method, status

---

## 10. Marketplace Commissions (Future-ready, architecture only)

### `commission_rules`
`id, category, country, commission_rate, min_amount, max_amount, created_at`

Needed if the marketplace later charges transaction commissions on sales.

---

## 11. Financial Security — Double-Entry Ledger (NEW)

### Ledger architecture
```sql
CREATE TABLE ledger_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_type TEXT NOT NULL,   -- asset | liability | revenue | expense
  currency TEXT NOT NULL,
  balance REAL DEFAULT 0
);
CREATE TABLE ledger_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL,
  entry_type TEXT NOT NULL,   -- debit | credit
  amount REAL NOT NULL,
  reference_type TEXT,
  reference_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```
**Rule:** Every financial event posts matching debit/credit entries. Total debits = total credits (double-entry integrity). Balances derive from entries.

---

## 12. Multi-Currency (NEW)

Never rely on live conversion only.

### `exchange_rates`
`id, from_currency, to_currency, rate, effective_date`

### `currency_pairs`
`id, base_currency, quote_currency, is_active`

### `currency_snapshots`
`id, currency, base_currency, rate, snapshot_date`

**Rule:** Store historical rates for accurate reporting; live rates update snapshots on a schedule.

---

## 13. API Contracts

Standard `{ success, data, meta, error }`.
- `POST /api/billing/subscribe` (plan_id, billing_cycle, coupon_code)
- `POST /api/billing/cancel`
- `POST /api/billing/renew`
- `GET /api/billing/entitlements` (resolved feature keys)
- `GET /api/billing/invoices`
- `GET /api/billing/invoices/:id` (with invoice_hash verification)
- `POST /api/billing/payments`
- `POST /api/billing/refunds`
- `GET /api/billing/plans`
- `POST /api/billing/coupons/apply`
- `POST /api/billing/boosts`
- `GET /api/billing/revenue` (admin)
- `GET /api/billing/subscription/history`
- Team/company/enterprise management endpoints

---

## 14. Scalability Plan
- Indexed queries on user_id, plan_id, status, period
- Entitlements cached; resolved from feature keys
- Async recurring billing via queue
- Event-sourced revenue tables for analytics
- Multi-gateway abstraction (Stripe, PayPal, CMI, Bank Transfer)
- Double-entry ledger for financial integrity
- Stored historical exchange rates

---

## 15. Implementation Plan (after approval)
1. Migration `monetization_engine.sql`
2. Backend module `monetization-engine.js` (entitlements, subscriptions, billing, ledger, boosts, revenue)
3. Register in `server.js`
4. Tests `test/monetization-engine.test.js`
5. Report `MONETIZATION_REPORT.md`

---

*End of Monetization Architecture V2 — awaiting approval.*