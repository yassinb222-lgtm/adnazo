# System Boundaries & Modules

**Date:** 2026-08-09
**Status:** Final platform module boundaries — after this, implementation may begin.

---

## 1. Marketplace Core
- **Purpose:** The primary ads marketplace — listing, searching, and managing ads/products.
- **Responsibilities:** Ad CRUD, categories, brands, products, favorites, ad lifecycle/status, moderation.
- **Owned Tables:** `ads`, `products`, `brands`, `categories`, `countries`, `cities`, `ad_versions`, `ad_statistics`, `favorites`, `brand_followers`, `product_favorites`, `moderation_queue`.
- **Owned APIs:** `/api/ads`, `/api/products`, `/api/brands`, `/api/categories`, `/api/my-ads`, `/api/admin/ads`, `/api/admin/moderation`.
- **Events Published:** `AdCreated`, `AdUpdated`, `AdApproved`, `AdRejected`, `AdArchived`.
- **Events Consumed:** `UserVerified`, `BadgeAwarded` (for badges on ads).
- **Dependencies:** Trust & Reputation Engine (trust_score in ranking), Monetization Engine (entitlements for ad limits).
- **Future Risks:** Schema drift with Products; moderation queue growth.

## 2. Trust & Reputation Engine
- **Purpose:** Verification, trust scores, reviews, fraud detection, badges.
- **Responsibilities:** 8-level verification, weighted trust score, verified reviews, fraud events, dynamic badges, reputation snapshots.
- **Owned Tables:** `verification_requests`, `verification_history`, `verification_documents`, `trust_reviews`, `trust_score_history`, `trust_audit_logs`, `fraud_events`, `badges`, `user_badges`, `reputation_snapshots`, `account_types`.
- **Owned APIs:** `/api/trust/*`, `/api/admin/trust/*`.
- **Events Published:** `UserVerified`, `TrustScoreChanged`, `BadgeAwarded`, `ReviewCreated`, `ReviewApproved`, `FraudDetected`.
- **Events Consumed:** `AdApproved`, `AdRejected` (affect trust score).
- **Dependencies:** Marketplace Core (ads for score), Monetization (verification eligibility).
- **Future Risks:** Table collisions with legacy services; score recalculation cost.

## 3. Monetization Engine
- **Purpose:** Subscriptions, billing, featured ads, boosts, revenue.
- **Responsibilities:** Entitlement-based plans, subscription lifecycle, billing (invoices/payments/refunds/coupons), recurring billing, featured auctions, boosts, revenue analytics, double-entry ledger.
- **Owned Tables:** `subscription_plans`, `entitlements`, `subscriptions`, `subscription_history`, `billing_audit_logs`, `invoices`, `transactions`, `payments`, `refunds`, `coupons`, `promo_codes`, `tax_rules`, `ad_placements`, `ad_boosts`, `subscription_events`, `payment_events`, `revenue_snapshots`, `exchange_rates`, `currency_pairs`, `currency_snapshots`, `ledger_accounts`, `ledger_entries`.
- **Owned APIs:** `/api/billing/*`, `/api/subscription/*`.
- **Events Published:** `SubscriptionCreated`, `RenewalPending`, `RenewalSucceeded`, `RenewalFailed`, `SubscriptionExpired`, `PaymentSucceeded`, `PaymentFailed`, `RefundIssued`.
- **Events Consumed:** `UserVerified` (verification gating), `FraudDetected` (fraud gating).
- **Dependencies:** Trust (fraud gating), Payment Platform (gateways), Marketplace (entitlement enforcement).
- **Future Risks:** Payment reconciliation; multi-currency accuracy.

## 4. Notification Engine
- **Purpose:** Deliver notifications across channels.
- **Responsibilities:** In-app, push, email notifications; preferences; read/unread.
- **Owned Tables:** `notifications`, `notification_preferences`, `push_subscriptions`, `notification_delivery_logs`.
- **Owned APIs:** `/api/notifications`, `/api/push/*`, `/api/notification-preferences`.
- **Events Published:** `NotificationSent`.
- **Events Consumed:** All domain events (UserVerified, PaymentSucceeded, AdApproved, etc.) to notify users.
- **Dependencies:** All engines (as event consumers).
- **Future Risks:** Notification fatigue; delivery reliability.

## 5. Search Engine
- **Purpose:** Enterprise search across ads, products, brands, advertisers.
- **Responsibilities:** Full-text search, suggestions, trending, ranking (ad_rank + trust + review).
- **Owned Tables:** `search_logs`, `trending_searches`, `search_analytics`, `saved_searches`.
- **Owned APIs:** `/api/search`, `/api/search/suggestions`, `/api/search/trending`, `/api/ai-search`.
- **Events Published:** `SearchPerformed`.
- **Events Consumed:** `AdCreated`, `AdUpdated` (reindex), `TrustScoreChanged` (ranking update).
- **Dependencies:** Marketplace Core (ads), Trust (ranking).
- **Future Risks:** Index consistency; ranking drift.

## 6. Analytics Engine
- **Purpose:** Platform analytics, ad performance, revenue metrics.
- **Responsibilities:** Ad events, revenue snapshots, KPIs (MRR, ARR, churn), forecasting.
- **Owned Tables:** `ad_events`, `analytics_events`, `subscription_events`, `payment_events`, `revenue_snapshots`.
- **Owned APIs:** `/api/analytics/*`, `/api/revenue/*`.
- **Events Published:** `AnalyticsUpdated`.
- **Events Consumed:** All domain events for metric aggregation.
- **Dependencies:** All engines (event consumers).
- **Future Risks:** Event volume; aggregation latency.

## 7. Admin Platform
- **Purpose:** Central administration.
- **Responsibilities:** User/ad management, verification review, moderation, fraud review, revenue dashboard, audit logs.
- **Owned Tables:** `audit_logs`, `billing_audit_logs`, `company_audit_logs`.
- **Owned APIs:** `/api/admin/*`.
- **Events Published:** `AdminAction`.
- **Events Consumed:** FraudDetected, PaymentFailed (alerts).
- **Dependencies:** All engines.
- **Future Risks:** Permission sprawl.

## 8. Business Platform
- **Purpose:** Business accounts with teams and roles.
- **Responsibilities:** Company profiles, teams, members, permissions, audit.
- **Owned Tables:** `company_profiles`, `company_teams`, `company_members`, `company_audit_logs`.
- **Owned APIs:** `/api/company/*`.
- **Events Published:** `CompanyMemberAdded`, `CompanyUpdated`.
- **Events Consumed:** SubscriptionCreated (plan gating).
- **Dependencies:** Monetization, Marketplace.
- **Future Risks:** Role/permission complexity.

## 9. Enterprise Platform
- **Purpose:** Enterprise accounts with departments and centralized billing.
- **Responsibilities:** Departments, role hierarchy, multi-user management, consolidated billing.
- **Owned Tables:** `enterprise_accounts`, `enterprise_departments`, `enterprise_members`, `enterprise_billing`.
- **Owned APIs:** `/api/enterprise/*`.
- **Events Published:** `EnterpriseProvisioned`, `DepartmentCreated`.
- **Events Consumed:** SubscriptionRenewed (billing).
- **Dependencies:** Business Platform, Monetization.
- **Future Risks:** Contract-level billing complexity.

## 10. AI Platform (future)
- **Purpose:** AI search, recommendations, content moderation, fraud detection.
- **Responsibilities:** AI search, recommendations, categorization, moderation, insights.
- **Owned Tables:** `ai_trends`, `ai_model_events`.
- **Owned APIs:** `/api/ai/*`.
- **Events Published:** `AIInsightGenerated`.
- **Events Consumed:** All domain events (training signals).
- **Dependencies:** All engines (data sources).
- **Future Risks:** Model drift; cost.

## 11. Payment Platform
- **Purpose:** Payment gateway abstraction.
- **Responsibilities:** Stripe, PayPal, CMI, Bank Transfer; payment processing, refunds, verification.
- **Owned Tables:** `payment_gateways`, `payments`, `transactions`, `refunds`, `ledger_entries`.
- **Owned APIs:** `/api/payments/*`.
- **Events Published:** `PaymentSucceeded`, `PaymentFailed`, `RefundIssued`.
- **Events Consumed:** Billing requests.
- **Dependencies:** Monetization Engine.
- **Future Risks:** Gateway API changes; chargebacks.

## 12. Internationalization Platform
- **Purpose:** Multi-language, multi-country, multi-currency.
- **Responsibilities:** Translations, countries, cities, currencies, tax rules, exchange rates.
- **Owned Tables:** `translations`, `countries`, `cities`, `currencies`, `tax_rules`, `exchange_rates`, `currency_pairs`, `currency_snapshots`.
- **Owned APIs:** `/api/translations`, `/api/countries`, `/api/cities`, `/api/currencies`.
- **Events Published:** `LocaleUpdated`, `CurrencyRateUpdated`.
- **Events Consumed:** None directly.
- **Dependencies:** All engines (localization).
- **Future Risks:** Localization coverage; currency volatility.

---

## Module Dependency Summary
```
Marketplace Core ← Trust ← Monetization ← Payment
       ↑              ↑         ↑
Search ←──────────────┴─────────┘
Analytics ← consumes all events
Notification ← consumes all events
Admin ← depends on all
Business/Enterprise ← Monetization + Marketplace
AI (future) ← consumes all
Internationalization ← consumed by all
```

---

*End of System Boundaries & Modules — implementation may begin.*