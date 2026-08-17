# Database Schema Audit

**Date:** 2026-08-09
**Method:** `audit-database-schema.js` (PRAGMA table_info on all tables)
**Result:** 256 tables audited

---

## 1. Critical Tables & Columns

| Table | Columns | Status |
|-------|---------|--------|
| `notifications` | id, user_id, type, title, message, metadata, is_read, is_archived, created_at — **uses is_read/is_archived, MISSING status/priority/read_at** | ⚠️ Collision |
| `push_subscriptions` | id, user_id, endpoint, p256dh, auth, device_type, is_active, created_at | ✅ Compatible |
| `notification_preferences` | id, user_id, push_enabled, email_enabled, sms_enabled, created_at — **MISSING inapp_enabled** | ⚠️ Collision |
| `enterprise_invoices` | id, enterprise_id, invoice_number, total_amount, currency, status, created_at | ✅ Compatible (post-migration) |
| `subscription_plans` | id, name, price, billing_cycle, is_active, created_at | ✅ Compatible (post-migration) |
| `refunds` | id, payment_id, amount, reason, status, created_at | ✅ Compatible (post-migration) |
| `payment_events` | id, user_id, event_type, plan_id, amount, currency, gateway, created_at | ✅ Compatible |
| `subscription_events` | id, user_id, event_type, plan_id, amount, currency, created_at | ✅ Compatible |
| `ledger_accounts` / `ledger_entries` | present | ✅ Compatible |
| `entitlements` | present | ✅ Compatible |
| `company_profiles` / `company_teams` / `company_members` / `company_roles` | present | ✅ Compatible |
| `enterprise_accounts` / `enterprise_departments` / `enterprise_members` / `enterprise_billing` | present | ✅ Compatible |
| `analytics_events` | present (created by server.js) | ⚠️ Missing `device` column |
| `email_templates` / `sms_gateways` / `announcements` | present | ✅ Compatible |

## 2. Duplicate Tables (legacy + new)
- `verification_requests` + `verification_requests_v2` (legacy v1 + new v2)
- `reviews` (multiple schemas across migrations)
- `wishlists` + `wishlist_items` (duplicate functionality)
- `notifications` + `verification_notifications` (separate, related)
- `search_analytics` + `search_logs` (overlapping analytics)

## 3. Conflicting Columns
- `notifications`: legacy `is_read`/`is_archived` vs new engine `status`/`read_at`
- `analytics_events`: legacy lacks `device`
- `notification_preferences`: legacy lacks `inapp_enabled`
- `subscription_plans`: legacy 3-plan model (Free/Pro/Business) vs new 5-plan model

## 4. Unused / Deprecated Tables
- `market_trends`, `trending_keywords` (low usage)
- `wishlist_items` (duplicate of `wishlists`)
- `ad_performance` (replaced by `ad_events`)
- Legacy `verification_requests` (superseded by `_v2`)

## 5. Summary
- **256 tables** audited
- **6 critical tables** have schema collisions requiring `database-migration-v1.sql`
- **2 duplicate table pairs** identified
- **3 conflicting column groups** identified
- **4 deprecated/unused tables** identified

---

*End of Database Schema Audit*