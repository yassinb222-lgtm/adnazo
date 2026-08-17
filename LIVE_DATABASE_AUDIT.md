# Live Database Audit

**Phase:** 16.1  
**Date:** 2026-08-13  
**Engine:** sqlite  
**Status:** PASSED

---

## Overview

| Metric | Value |
|--------|-------|
| Tables | 351 |
| Indexes | 381 |
| Journal mode | wal |
| Foreign keys | Enabled |

---

## Table Counts (sample)

- **abuse_reports:** 1
- **account_types:** 4
- **activity_feed:** 5
- **ad_boosts:** 0
- **ad_campaigns:** 1
- **ad_clicks:** 2
- **ad_conversions:** 2
- **ad_events:** 0
- **ad_impressions:** 2
- **ad_interests:** 0
- **ad_languages:** 5
- **ad_objectives:** 18
- **ad_performance:** 3
- **ad_places:** 0
- **ad_sources:** 8
- **ad_statistics:** 0
- **ad_status_history:** 0
- **ad_types:** 17
- **ad_versions:** 0
- **ad_views:** 4
- **ads:** 3
- **advertiser_analytics:** 1
- **advertiser_badges:** 0
- **advertiser_billing:** 0
- **advertiser_reputation:** 1

---

## Indexes (sample)

- idx_ads_gender_target on ads
- idx_ads_language on ads
- idx_conversations_user1 on conversations
- idx_conversations_user2 on conversations
- idx_message_attachments_message on message_attachments
- idx_messages_conversation on messages
- idx_messages_sender on messages
- idx_messages_receiver on messages
- idx_notifications_user_unread on notifications
- idx_ad_versions_ad_id on ad_versions
- idx_brands_name on brands
- idx_products_name on products
- idx_products_brand_id on products
- idx_products_category on products
- idx_product_views_product_id on product_views
- idx_product_views_user_id on product_views
- idx_product_views_created_at on product_views
- idx_product_favorites_unique on product_favorites
- idx_product_favorites_product_id on product_favorites
- idx_product_favorites_user_id on product_favorites
- idx_ad_views_ad_id on ad_views
- idx_ad_views_user_id on ad_views
- idx_ad_views_created_at on ad_views
- idx_recommendations_user_id on recommendations
- idx_recommendations_source on recommendations
- idx_recommendations_target on recommendations
- idx_recommendations_type on recommendations
- idx_recommendations_score on recommendations
- idx_recommendation_feedback_user_id on recommendation_feedback
- idx_recommendation_feedback_target on recommendation_feedback

---

## Backup Status

| Field | Value |
|-------|-------|
| Backup directory | ./backups |
| Total backups | 1 |
| Retention days | 7 |
| DR validated | Yes |

---

## Migrations

- add-campaigns-daily-budget.sql
- add_ad_objective_to_ads.sql
- add_ad_type_to_ads.sql
- add_age_targeting_to_ads.sql
- add_company_profile_fields.sql
- add_is_featured_to_ads.sql
- add_language_to_users.sql
- add_product_fields.sql
- add_region_to_ads.sql
- add_target_age_group.sql
- add_target_gender.sql
- add_target_interests.sql
- add_target_language.sql
- advertisements_status_system.sql
- advertisement_engine.sql
- alter_ads_add_brand_id.sql
- alter_ads_add_fields.sql
- alter_ads_add_gender_target.sql
- create_ads_indexes.sql
- create_ads_table.sql
- create_ads_table_full.sql
- create_ads_table_full_schema.sql
- create_ads_table_with_advertiser_fk.sql
- create_advertisers_table.sql
- create_advertiser_analytics.sql
- create_advertiser_badges.sql
- create_advertiser_reviews.sql
- create_advertiser_trust_scores.sql
- create_advertiser_verification.sql
- create_advertiser_verifications.sql
- create_advertising_network.sql
- create_ad_campaigns.sql
- create_ad_clicks.sql
- create_ad_impressions.sql
- create_ad_languages_table.sql
- create_ad_sources_table.sql
- create_ad_versions_table.sql
- create_ad_views_table.sql
- create_age_groups.sql
- create_ai_marketplace.sql
- create_ai_recommendation_foundation.sql
- create_ai_system.sql
- create_analytics_foundation.sql
- create_attendance_table.sql
- create_audience_interests.sql
- create_audit_logs_table.sql
- create_backup_logs.sql
- create_billing_system.sql
- create_blocked_users.sql
- create_brands_table.sql
- create_brand_followers_table.sql
- create_campaigns_system.sql
- create_categories.sql
- create_categories_table.sql
- create_chat_participants.sql
- create_chat_system.sql
- create_cities_table.sql
- create_commerce_platform.sql
- create_company_calendar_table.sql
- create_conversations_table.sql
- create_countries_table.sql
- create_coupons_system.sql
- create_crm_customers_table.sql
- create_crm_leads_table.sql
- create_currencies_table.sql
- create_discovery_platform.sql
- create_employees_table.sql
- create_enterprise_payment_system.sql
- create_enterprise_subscription_monetization.sql
- create_erp_system.sql
- create_favorites_table.sql
- create_featured_ads.sql
- create_featured_ads_system.sql
- create_financial_reports_table.sql
- create_gender_categories.sql
- create_global_expansion_system.sql
- create_global_platform.sql
- create_imported_ads_table.sql
- create_languages_table.sql
- create_marketplace_system.sql
- create_market_reports_table.sql
- create_market_trends_table.sql
- create_messages_table.sql
- create_mobile_backend_system.sql
- create_mobile_foundation.sql
- create_moroccan_categories.sql
- create_morocco_cities.sql
- create_morocco_cities_full.sql
- create_notifications_table.sql
- create_notification_archive.sql
- create_notification_center.sql
- create_orders_indexes.sql
- create_payments_status_index.sql
- create_payments_user_index.sql
- create_payment_system.sql
- create_payroll_table.sql
- create_platforms_table.sql
- create_privacy_consents_table.sql
- create_products_indexes.sql
- create_products_table.sql
- create_product_categories_hierarchy.sql
- create_product_favorites_table.sql
- create_product_views_table.sql
- create_pwa_system.sql
- create_ratings_summary.sql
- create_recommendations_table.sql
- create_recommendation_feedback_table.sql
- create_recommendation_logs.sql
- create_refunds_table.sql
- create_revenue_platform.sql
- create_review_reports.sql
- create_roles_table.sql
- create_saved_searches.sql
- create_search_analytics.sql
- create_search_history_table.sql
- create_search_indexes.sql
- create_seller_marketplace.sql
- create_simple_interests.sql
- create_social_features_system.sql
- create_social_platforms_table.sql
- create_sponsored_ads.sql
- create_subscriptions_table.sql
- create_subscription_system.sql
- create_support_tickets_table.sql
- create_system_logs.sql
- create_tasks_table.sql
- create_tax_rules_table.sql
- create_trending_searches_table.sql
- create_trust_ecosystem.sql
- create_trust_reputation_system.sql
- create_unique_review_index.sql
- create_users_table.sql
- create_user_reports.sql
- create_user_subscriptions.sql
- create_user_views_table.sql
- create_verification_logs.sql
- create_verification_system.sql
- create_verification_types_system.sql
- expand-campaigns-schema.sql
- recreate_chat_conversations_v2.sql
- recreate_chat_messages_v2.sql
- recreate_coupons_v2.sql
- recreate_fraud_flags.sql
- recreate_invoices.sql
- recreate_invoices_v2.sql
- recreate_notification_delivery_logs_v2.sql
- recreate_notification_preferences_v2.sql
- recreate_payments.sql
- recreate_payments_v2.sql
- recreate_push_subscriptions_v2.sql
- recreate_reviews_v2.sql
- recreate_review_reports_v2.sql
- recreate_saved_searches_v2.sql
- recreate_subscription_plans.sql
- recreate_subscription_plans_v2.sql
- recreate_trending_searches_v2.sql
- recreate_verification_documents_v2.sql
- recreate_verification_logs_v2.sql
- recreate_verification_requests_v2.sql
- reference_data.sql
- repair_countries_schema.sql
- seed_ads.sql
- seed_brands_extended.sql
- seed_categories_extended.sql
- seed_marketplace_data.sql
- update_ad_statuses.sql
- update_audit_logs_system.sql
- update_enterprise_payment_system_v2.sql
- update_messages_table.sql
- update_payment_transactions_schema.sql
- update_subscription_plans.sql
- update_vendor_payouts_schema.sql
- update_verification_system_v2.sql
- update_wallets_decimal.sql
- update_wallet_transactions_decimal.sql

**Migration count:** 175

---

**Database Audit:** PASSED
