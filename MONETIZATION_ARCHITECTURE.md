# Monetization & Business Ecosystem Architecture

**Version:** 1.0
**Date:** 2026-08-09
**Status:** Pending review — do not implement yet.

---

## 1. Overview
A monetization engine supporting Individuals, Professionals, Businesses, and Enterprises: subscription plans, featured ads, billing, business/enterprise accounts, ad boosts, revenue analytics, multi-gateway payments, and security.

---

## 2. Subscription System

### Plans
| Plan | Ads | Storage | Featured | Team | Analytics | Verification | API |
|------|-----|---------|----------|------|-----------|---------------|-----|
| Free | 5 | 100MB | 0 | 1 | No | L1 | No |
| Starter | 20 | 1GB | 1 | 1 | Basic | L2 | No |
| Professional | 100 | 10GB | 5 | 3 | Full | L3 | Yes |
| Business | 500 | 50GB | 20 | 10 | Full+ | L4 | Yes |
| Enterprise | Unlimited | 500GB | 100 | Unlimited | Full+ | L5+ | Yes |

### `subscription_plans` table
`id, name, price, billing_cycle, ads_limit, storage_limit, featured_ads_limit, team_members, analytics_access, verification_eligibility, api_access, features_json`

### `subscriptions` table
`id, user_id, plan_id, status, start_date, end_date, auto_renew, created_at`

---

## 3. Featured Ads Engine

### Ad types & ranking
- **Featured Ads** — boosted by plan entitlement
- **Premium Ads** — highest placement
- **Sponsored Ads** — paid placement
- **Homepage Ads** — homepage carousel
- **Search Sponsored Ads** — search results top

### Ranking logic
```
placement_rank = base_rank * 0.5
              + boost_level * 0.3
              + trust_score * 0.2
```
`boost_level`: Featured=1, Premium=2, Sponsored=3, Homepage=4, Search=5.

### `ad_placements` table
`id, ad_id, placement_type, boost_level, starts_at, ends_at, status`

---

## 4. Billing Engine

### Tables
- `invoices` — id, user_id, amount, currency, status, due_date, tax_amount, created_at
- `transactions` — id, invoice_id, user_id, amount, currency, gateway, status, created_at
- `payments` — id, user_id, amount, currency, provider, payment_method, status
- `refunds` — id, payment_id, amount, reason, status
- `coupons` — id, code, discount_type, discount_value, max_uses, expires_at
- `promo_codes` — id, code, description, valid_from, valid_to, usage_limit
- `tax_rules` — id, country, tax_rate, tax_type

### Multi-country
- Currency per country (MAD, EUR, USD, etc.)
- Tax rules per country
- Localized invoices

---

## 5. Business Accounts

### Tables
- `company_profiles` — id, owner_id, name, logo, country, city, verified
- `company_teams` — id, company_id, name
- `company_members` — id, company_id, user_id, role, permissions_json
- `company_audit_logs` — id, company_id, user_id, action, metadata_json

### Roles
Owner, Admin, Manager, Member. Permissions per role (manage ads, billing, team, analytics).

---

## 6. Enterprise Accounts

### Tables
- `enterprise_accounts` — id, company_id, billing_contact, contract_start, contract_end
- `enterprise_departments` — id, enterprise_id, name, manager_id
- `enterprise_members` — id, enterprise_id, department_id, user_id, role, permissions_json
- `enterprise_billing` — id, enterprise_id, billing_cycle, payment_method, auto_renew

### Features
Centralized billing, role hierarchy (Owner → Dept Manager → Member), multi-user management, consolidated invoices.

---

## 7. Advertisement Boost System

### Boost types
- Boost Ad (increase visibility)
- Promote Ad (paid promotion)
- Homepage Placement
- Search Placement
- Category Placement

### Pricing model
```
boost_price = base_price * placement_multiplier * duration_multiplier
```
Placement multipliers: Boost=1, Promote=1.5, Homepage=3, Search=2, Category=1.5.

### `ad_boosts` table
`id, ad_id, boost_type, placement, price, starts_at, ends_at, status`

---

## 8. Revenue Analytics

### KPIs
- MRR (Monthly Recurring Revenue)
- ARR (Annual Recurring Revenue)
- Subscriptions (active, new, cancelled)
- Conversion Rate (visitors → subscribers)
- Churn Rate (cancelled / active)
- Revenue Forecasting (trend-based)

### `revenue_metrics` table
`id, metric_type, value, period, created_at`

---

## 9. Future Payment Gateways

### Gateway abstraction
```
PaymentGateway interface:
  createPayment()
  verifyPayment()
  refundPayment()
  getStatus()
```
Supported: Stripe, PayPal, CMI (Morocco), Bank Transfer. New gateways implement the interface — no redesign.

### `payment_gateways` table
`id, name, provider, config_json, is_active`

---

## 10. Security

- **Payment audit logs** — every payment/refund action logged
- **Fraud protection** — risk_score from trust engine gates payments
- **Subscription abuse detection** — duplicate accounts, chargeback patterns
- **Invoice integrity** — immutable invoice records, hash verification

---

## 11. API Contracts
Standard `{ success, data, meta, error }`. Endpoints for plans, subscribe, invoices, payments, refunds, coupons, boosts, placements, revenue metrics, company/enterprise management.

---

## 12. Scalability Plan
- Indexed queries on user_id, plan_id, status, period
- Cached plan entitlements
- Async billing via queue
- Multi-gateway abstraction
- Revenue metrics via cron aggregation

---

*End of Monetization Architecture — awaiting review.*