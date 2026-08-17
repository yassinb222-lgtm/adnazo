# Monetization Implementation Checklist

**Date:** 2026-08-09
**Status:** Ready for implementation (Monetization Architecture V2 pending approval)

---

## 1. Tables
- [ ] `subscription_plans` (Free, Starter, Professional, Business, Enterprise)
- [ ] `entitlements` (plan_id, feature_key, feature_value)
- [ ] `subscriptions`
- [ ] `subscription_history`
- [ ] `billing_audit_logs`
- [ ] `invoices` (+ invoice_hash, status_history_json)
- [ ] `transactions`
- [ ] `payments`
- [ ] `refunds`
- [ ] `coupons`
- [ ] `promo_codes`
- [ ] `tax_rules`
- [ ] `ad_placements` (+ pricing_model, bid_amount, winning_bid)
- [ ] `ad_boosts`
- [ ] `subscription_events`
- [ ] `payment_events`
- [ ] `revenue_snapshots`
- [ ] `exchange_rates`
- [ ] `currency_pairs`
- [ ] `currency_snapshots`
- [ ] `ledger_accounts`
- [ ] `ledger_entries`
- [ ] Business: `company_profiles`, `company_teams`, `company_members`, `company_audit_logs`
- [ ] Enterprise: `enterprise_accounts`, `enterprise_departments`, `enterprise_members`, `enterprise_billing`
- [ ] Future (design only): `referrals`, `affiliate_commissions`, `affiliate_payouts`, `commission_rules`

## 2. Indexes
- [ ] `entitlements(plan_id, feature_key)`
- [ ] `subscription_history(user_id)`
- [ ] `billing_audit_logs(user_id)`
- [ ] `invoices(user_id)`, `(status)`
- [ ] `subscription_events(user_id, event_type)`
- [ ] `payment_events(user_id, event_type)`
- [ ] `revenue_snapshots(period)`
- [ ] `exchange_rates(from, to, effective_date)`
- [ ] `ledger_entries(account_id, created_at)`

## 3. Services
- [ ] Entitlement engine (feature-key resolution)
- [ ] Subscription engine (create/upgrade/downgrade/renew/cancel + history)
- [ ] Billing engine (invoices, payments, refunds, coupons, tax)
- [ ] Recurring billing engine (event-driven renewal workflow)
- [ ] Featured ads engine (fixed + auction modes)
- [ ] Boost system
- [ ] Revenue analytics (MRR, ARR, churn, conversion, forecasting)
- [ ] Double-entry ledger
- [ ] Multi-currency (exchange rates, snapshots)
- [ ] Business & enterprise account management
- [ ] Payment gateway abstraction (Stripe, PayPal, CMI, Bank Transfer)

## 4. Events
- [ ] `SubscriptionCreated`
- [ ] `RenewalPending`
- [ ] `RenewalSucceeded`
- [ ] `RenewalFailed`
- [ ] `SubscriptionExpired`
- [ ] `PaymentSucceeded`
- [ ] `PaymentFailed`
- [ ] `RefundIssued`
- [ ] Standard payload: event, version, occurredAt, aggregateId, data, metadata

## 5. APIs
- [ ] `POST /api/billing/subscribe`
- [ ] `POST /api/billing/cancel`
- [ ] `POST /api/billing/renew`
- [ ] `GET /api/billing/entitlements`
- [ ] `GET /api/billing/invoices`
- [ ] `GET /api/billing/invoices/:id` (hash verify)
- [ ] `POST /api/billing/payments`
- [ ] `POST /api/billing/refunds`
- [ ] `GET /api/billing/plans`
- [ ] `POST /api/billing/coupons/apply`
- [ ] `POST /api/billing/boosts`
- [ ] `GET /api/billing/revenue` (admin)
- [ ] `GET /api/billing/subscription/history`
- [ ] Company/enterprise management endpoints

## 6. Security Controls
- [ ] Payment audit logs (every action logged)
- [ ] Invoice immutability + hash verification
- [ ] Double-entry ledger integrity (debits = credits)
- [ ] Fraud protection (risk_score gates payments)
- [ ] Subscription abuse detection
- [ ] Rate limiting on billing endpoints
- [ ] Multi-currency accuracy (stored historical rates)

## 7. Tests
- [ ] Subscription create/upgrade/downgrade/renew/cancel + history
- [ ] Entitlement resolution
- [ ] Billing (invoice, payment, refund, coupon)
- [ ] Recurring billing workflow (events)
- [ ] Featured ads ranking (fixed + auction)
- [ ] Revenue metrics (MRR, ARR, churn)
- [ ] Ledger double-entry integrity
- [ ] Invoice hash verification
- [ ] Multi-currency conversion

---

*Checklist generated per Monetization Architecture V2.*