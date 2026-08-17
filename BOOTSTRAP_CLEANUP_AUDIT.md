# BOOTSTRAP CLEANUP AUDIT

**Date:** 2026-08-10
**Scope:** Audit of `initializeDatabase()` and all bootstrap/database initialization logic
**Type:** AUDIT ONLY — no code changes, no schema changes, no migrations, no removals

---

## 1. Executive Summary

The `initializeDatabase()` function in `server.js` (the bootstrap/database initialization logic) is the single largest source of startup risk in the application. It creates ~33 tables, ~40 indexes, and runs several seed operations. A Root Cause Analysis already identified a **critical schema conflict** in the `categories` table (`no such column: name_ar` — see `CATEGORIES_NAME_AR_RCA.md`) and a resolved `market_reports` conflict (see `DATABASE_INIT_ERROR_RCA.md` / `MARKET_REPORTS_SCHEMA_FIX_REPORT.md`).

This audit inventories the full bootstrap, documents duplicate table definitions, duplicate/invalid indexes, legacy seeds, dead bootstrap logic, and startup risks, and produces a cleanup roadmap ordered by risk.

**Key findings:**
- **1 CRITICAL** startup risk: `categories` schema conflict (table created with legacy `name` schema; seed expects `name_ar`)
- **4+ duplicate table definitions** across migrations (categories, and potential conflicts in other reference tables)
- **Multiple legacy seed files** using obsolete schemas
- Several **defensive migrations** (ALTER TABLE ADD COLUMN) that are safe but indicate schema drift
- **No code changes made** (per audit-only mandate)

---

## 2. initializeDatabase Inventory

The `initializeDatabase()` function in `server.js` performs the following operations in order:

### CREATE TABLE Operations
| # | Table | Key Columns | Indexes Created |
|---|-------|-------------|-----------------|
| 1 | `users` | id, full_name, email (UNIQUE), password, role, created_at | — |
| 2 | `advertisers` | id, company_name, email (UNIQUE), password, phone, website, created_at | — |
| 3 | `ads` | id, advertiser_id, product_name, title, description, image_url, video_url, country, city, category, brand, brand_id, website_link, platform, platform_source, status, views, clicks, favorites, shares, is_archived, is_draft, gender_target, language, created_at | idx_ads_gender_target, idx_ads_language |
| 4 | `import_logs` | id, source_type, source_name, records_total, records_imported, duplicates_detected, status, message, created_at | — |
| 5 | `search_logs` | id, query, user_id, results_count, created_at | — |
| 6 | `trending_searches` | id, keyword (UNIQUE), searches_count | — |
| 7 | `market_reports` | id, title, report_type, report_data, generated_at | idx_market_reports_type, idx_market_reports_generated_at |
| 8 | `market_trends` | id, trend_name, category, score, created_at | — |
| 9 | `recently_viewed` | id, user_id, ad_id, created_at | — |
| 10 | `favorites` | id, user_id, ad_id, created_at | — |
| 11 | `messages` | id, sender_id, receiver_id, conversation_id, message, attachment_type, attachment_url, attachment_name, is_read, created_at | idx_messages_conversation, idx_messages_sender, idx_messages_receiver |
| 12 | `conversations` | id, user1_id, user2_id, last_message_at, created_at (UNIQUE) | idx_conversations_user1, idx_conversations_user2 |
| 13 | `message_attachments` | id, message_id, attachment_type, file_url, file_name, file_size, mime_type, created_at | idx_message_attachments_message |
| 14 | `notifications` | id, user_id, type, title, message, metadata, is_read, created_at | idx_notifications_user_unread |
| 15 | `system_logs` | id, level, message, created_at | — |
| 16 | `backup_logs` | id, backup_name, status, created_at | — |
| 17 | `analytics_events` | id, user_id, event_type, target_type, target_id, platform, city, country, created_at | 6 indexes (user_id, event_type, target, platform, created_at, country_city) |
| 18 | `trending_keywords` | id, keyword, search_count, created_at | 3 indexes (keyword, search_count, created_at) |
| 19 | `subscriptions` | id, user_id, plan_id, start_date, end_date, status, created_at | — |
| 20 | `ad_versions` | id, ad_id, title, description, image_url, video_url, version_number, created_at | idx_ad_versions_ad_id |
| 21 | `brands` | id, name (UNIQUE), logo_url, website_url, description, country, created_at | idx_brands_name |
| 22 | `brand_followers` | id, brand_id, user_id, created_at | idx_brand_followers_brand_id, idx_brand_followers_user_id |
| 23 | `products` | id, brand_id, name, description, image_url, category, created_at | idx_products_name, idx_products_brand_id, idx_products_category |
| 24 | `product_views` | id, product_id, user_id, created_at | idx_product_views_product_id, idx_product_views_user_id, idx_product_views_created_at |
| 25 | `product_favorites` | id, product_id, user_id, created_at | idx_product_favorites_unique (UNIQUE), idx_product_favorites_product_id, idx_product_favorites_user_id |
| 26 | `ad_views` | id, ad_id, user_id, created_at | idx_ad_views_ad_id, idx_ad_views_user_id, idx_ad_views_created_at |
| 27 | `recommendations` | id, user_id, source_type, source_id, target_type, target_id, recommendation_type, score, created_at | 5 indexes (user_id, source, target, type, score) |
| 28 | `recommendation_feedback` | id, user_id, recommendation_id, target_type, target_id, action, created_at | 3 indexes (user_id, target, action) |
| 29 | `morocco_cities` | id, name_ar, name_en, region, latitude, longitude, population, is_major, created_at | idx_morocco_cities_name_ar, idx_morocco_cities_region |
| 30 | `categories` | id, name_ar, name_en, icon, description, is_active, created_at | idx_categories_name_ar, idx_categories_name_en |
| 31 | `countries` | id, name_ar, name_en, iso_code, phone_code, continent, flag_emoji, currency, is_active, created_at | idx_countries_name_ar, idx_countries_name_en, idx_countries_iso_code |
| 32 | `social_platforms` | id, name (UNIQUE), display_name_ar, display_name_en, logo_url, color_hex, icon_emoji, category, is_active, sort_order, created_at | idx_social_platforms_active |
| 33 | `ad_languages` | id, name (UNIQUE), display_name_ar, display_name_en, display_name_native, icon_emoji, is_active, sort_order, created_at | idx_ad_languages_active |

### Defensive ALTER TABLE Migrations (inside initializeDatabase)
| # | Table | Column Added | Guard |
|---|-------|-------------|-------|
| 1 | `ads` | `gender_target` | PRAGMA check |
| 2 | `ads` | `language` | PRAGMA check |
| 3 | `ads` | `brand_id` | PRAGMA check |
| 4 | `brand_followers` | DROP + recreate if legacy schema | PRAGMA check |

### Seed Operations (inside initializeDatabase)
| # | Table | Rows | Condition |
|---|-------|------|-----------|
| 1 | `categories` | 20 | if table empty (**FAILS — see Startup Risks**) |
| 2 | `countries` | 20 | if table empty |
| 3 | `morocco_cities` | 30 | if table empty |
| 4 | `social_platforms` | 10 | if table empty |
| 5 | `ad_languages` | 5 | if table empty |

---

## 3. Duplicate Tables

The `categories` table has **multiple conflicting definitions** across the codebase:

| Source | Schema Columns | Status |
|--------|---------------|--------|
| `server.js` `initializeDatabase()` | id, name_ar, name_en, icon, description, is_active, created_at | **CANONICAL** (expected) |
| `migrations/create_categories.sql` | id, name_ar, name_en, icon, description, is_active | Matches canonical |
| `migrations/reference_data.sql` | id, name, icon (+ others) | **LEGACY — uses `name` column** |
| `migrations/create_categories_table.sql` | id SERIAL, ... | **LEGACY — different schema** |
| `migrations/seed_categories_extended.sql` | seeds `(name, icon)` | **LEGACY — uses `name` column** |
| `migrations/seed_marketplace_data.sql` | seeds `(name, icon)` | **LEGACY — uses `name` column** |
| `migrations/create_moroccan_categories.sql` | id, name_ar, name_en, icon, description, is_active, parent_id | Matches canonical (+ parent_id) |
| `migrations/create_product_categories_hierarchy.sql` | id, name_ar, name_en, icon, description, is_active, parent_id | Matches canonical (+ parent_id) |

**Root cause of the startup error:** The actual `categories` table in the sqlite DB was created by a **legacy** migration using the `name` column. The canonical `CREATE TABLE IF NOT EXISTS categories (name_ar, ...)` in server.js is a no-op (table already exists), so the seed `INSERT INTO categories (name_ar, ...)` fails.

**Other potential duplicate/conflicting reference tables** (from the migration inventory):
- `migrations/reference_data.sql` also defines `countries`, `cities`, `platforms`, `age_groups`, `genders`, `ad_types`, `ad_objectives` — these may conflict with the server.js definitions of `countries`, `morocco_cities`, `social_platforms`, `ad_languages`. **Worth verifying** for the same class of conflict.

---

## 4. Duplicate Indexes

Most indexes in `initializeDatabase()` use `IF NOT EXISTS`, so duplicates are not fatal. However, the following are **potentially redundant or at risk**:

| Index | Table | Notes |
|-------|-------|-------|
| `idx_market_reports_type` | market_reports | Valid (report_type exists) |
| `idx_market_reports_generated_at` | market_reports | **Replacement** for removed `idx_market_reports_created_at` (created_at never existed) |
| `idx_product_favorites_unique` | product_favorites | UNIQUE — correct |
| `idx_product_favorites_product_id` + `idx_product_favorites_user_id` | product_favorites | Redundant with unique index (minor) |
| `idx_conversations_user1` + `idx_conversations_user2` | conversations | Redundant with the UNIQUE(user1_id, user2_id) constraint (minor) |
| 6 indexes on `analytics_events` | analytics_events | Many single-column indexes; could be consolidated (performance, not correctness) |
| 3 indexes on `trending_keywords` | trending_keywords | Similar consolidation opportunity |

**Invalid indexes:** The only invalid index (`idx_market_reports_created_at` on a non-existent `created_at` column) was **already removed** in the market_reports fix (Phase 8.5). No other index references a non-existent column in server.js.

---

## 5. Legacy Seeds

| Seed File | Table | Uses `name` (legacy) | Uses `name_ar` | Classification |
|-----------|-------|---------------------|----------------|----------------|
| `migrations/seed_categories_extended.sql` | categories | ✅ | ❌ | **LEGACY** |
| `migrations/seed_marketplace_data.sql` | categories | ✅ | ❌ | **LEGACY** |
| `migrations/create_categories.sql` | categories | ❌ | ✅ | **ACTIVE** (matches canonical) |
| `migrations/create_moroccan_categories.sql` | categories | ❌ | ✅ | **ACTIVE** (matches canonical + parent_id) |
| `migrations/create_product_categories_hierarchy.sql` | categories | ❌ | ✅ | **ACTIVE** (matches canonical + parent_id) |
| `migrations/reference_data.sql` | categories | ✅ | ❌ | **LEGACY** (also defines countries/cities/platforms/etc.) |
| `server.js` seed | categories | ❌ | ✅ | **ACTIVE** (canonical, but fails on legacy DB) |
| `server.js` seeds (countries, morocco_cities, social_platforms, ad_languages) | reference tables | n/a | n/a | **ACTIVE** |

**Classification summary:**
- **LEGACY (name-based):** `seed_categories_extended.sql`, `seed_marketplace_data.sql`, `reference_data.sql` (categories section)
- **ACTIVE (name_ar-based):** `create_categories.sql`, `create_moroccan_categories.sql`, `create_product_categories_hierarchy.sql`, server.js seeds
- **DEAD:** Any legacy seed that ran against a fresh DB using the `name` schema and is now superseded by the `name_ar` schema

---

## 6. Dead Bootstrap Logic

1. **`cron.schedule("0 2 * * *", () => { console.log("Running daily backup..."); })`** — an empty cron job that only logs. Effectively a **no-op / dead code** (noted in SERVER_DECOMPOSITION_AUDIT.md). No backup is actually performed.
2. **Duplicate `/api/notifications` definitions** — removed in Phase 8.4 (dead simple GET/PATCH variants).
3. **Legacy `name`-based category migrations** — effectively **dead/conflicting** but still present in `migrations/`. They only run if manually executed.
4. **The `brand_followers` DROP + recreate guard** — defensive but only relevant to legacy DBs.
5. **`getFreePlan` duplicate** — used in multiple places, but the helper is referenced consistently (not dead).

---

## 7. Startup Risk Findings

| # | Risk | Severity | Description |
|---|------|----------|-------------|
| 1 | `categories` schema conflict | **CRITICAL** | Table created with legacy `name` schema; server.js seed expects `name_ar` → `SQLITE_ERROR: no such column: name_ar` on every startup of an affected DB. Non-fatal (server boots) but aborts `initializeDatabase()` early. |
| 2 | `categories` seed aborts bootstrap | **HIGH** | Because the seed fails, all subsequent `initializeDatabase()` operations after the categories seed are skipped on that run (countries, morocco_cities, social_platforms, ad_languages seeds). These likely already exist, but a fresh DB could have missing reference data. |
| 3 | Legacy reference tables conflict | **MEDIUM** | `reference_data.sql` defines `countries`, `cities`, `platforms`, `age_groups`, `genders`, `ad_types`, `ad_objectives` with potentially different schemas than server.js. Could cause similar `no such column` errors if executed. |
| 4 | `brand_followers` legacy guard | **LOW** | The DROP+recreate guard is safe but could drop data if a legacy schema is detected. |
| 5 | Redundant indexes | **LOW** | `product_favorites` and `conversations` have redundant indexes; `analytics_events`/`trending_keywords` have many single-column indexes. Not startup-fatal. |
| 6 | Foreign key mismatch risk | **LOW** | `ads.brand_id REFERENCES brands(id)`, `subscriptions.plan_id REFERENCES subscription_plans(id)` — if `subscription_plans` is not created before `subscriptions`, a fresh DB could fail. **Verify creation order.** |
| 7 | Empty cron job | **LOW** | No-op backup scheduler; no functional impact. |

**Note:** The `market_reports` `created_at` conflict was already resolved (Phase 8.5). The remaining **primary** startup risk is the `categories` `name_ar` conflict.

---

## 8. Cleanup Roadmap

Ordered by risk (LOW → CRITICAL):

### LOW (safe, non-fatal)
1. **Remove the empty cron job** — the no-op backup scheduler.
2. **Consolidate redundant indexes** — `product_favorites` (drop 2 single-column or keep unique), `conversations` (drop 2 single-column or keep UNIQUE), `analytics_events`/`trending_keywords` (combine into composite indexes).
3. **Verify `subscription_plans` creation order** — ensure it's created before `subscriptions` (or add a guard).

### MEDIUM
4. **Harmonize legacy reference tables** — audit `reference_data.sql` (countries, cities, platforms, age_groups, genders, ad_types, ad_objectives) against server.js schemas; reconcile to prevent future conflicts.
5. **Remove/neutralize legacy `name`-based category seeds** — `seed_categories_extended.sql`, `seed_marketplace_data.sql` (clearly marked legacy).

### HIGH
6. **Fix the `categories` schema conflict** — recreate/alter the `categories` table to the canonical `name_ar`/`name_en` schema (Option A from `CATEGORIES_NAME_AR_RCA.md`), or add a migration guard that adapts the seed to the actual columns (Option C). **This is the recommended next actionable step.**

### CRITICAL
7. **Resolve the `categories` startup error** — the seed currently aborts bootstrap on every startup of an affected DB. Must be fixed before provisioning new environments or before production release.

---

## 9. Risk Assessment

| Risk Area | Level | Impact | Likelihood |
|-----------|-------|--------|------------|
| `categories` seed aborts bootstrap | **CRITICAL** | Missing reference data on fresh DBs; noisy startup logs | High (local DB) |
| Legacy reference table conflicts | MEDIUM | Potential `no such column` errors | Medium (dev environments) |
| Redundant indexes | LOW | Performance overhead only | Certain |
| Empty cron job | LOW | No functional impact | Certain |
| Foreign key creation order | LOW | Fresh DB failure risk | Low-Medium |

---

## 10. Recommendation

**Do NOT modify code/schema/migrations in this audit phase** (per mandate). The recommended next actionable step is a **separate cleanup phase** (e.g., Phase 8.6.2) that:

1. **Fixes the `categories` schema conflict** (CRITICAL) — the primary startup blocker.
2. **Removes/neutralizes legacy `name`-based category migrations** (HIGH).
3. **Removes the empty cron job** (LOW).
4. **Harmonizes reference tables** (MEDIUM).
5. **Consolidates redundant indexes** (LOW).

Each cleanup step should follow the same validation process: `node --check`, startup verification, and regression tests.

**Zero code changes were made in this audit.**

---

*End of Bootstrap Cleanup Audit.*