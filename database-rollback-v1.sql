-- ============================================================
-- Ads Market — Database Rollback v1
-- Rolls back migration v1 (drops added columns).
-- NOTE: SQLite ALTER TABLE DROP COLUMN supported in 3.35+.
-- ============================================================

-- 1. notifications
ALTER TABLE notifications DROP COLUMN read_at;
ALTER TABLE notifications DROP COLUMN priority;
ALTER TABLE notifications DROP COLUMN status;

-- 2. push_subscriptions
ALTER TABLE push_subscriptions DROP COLUMN device_type;
ALTER TABLE push_subscriptions DROP COLUMN is_active;

-- 3. notification_preferences
ALTER TABLE notification_preferences DROP COLUMN inapp_enabled;

-- 4. enterprise_invoices
ALTER TABLE enterprise_invoices DROP COLUMN status;
ALTER TABLE enterprise_invoices DROP COLUMN currency;
ALTER TABLE enterprise_invoices DROP COLUMN total_amount;
ALTER TABLE enterprise_invoices DROP COLUMN invoice_number;
ALTER TABLE enterprise_invoices DROP COLUMN enterprise_id;

-- 5. subscription_plans
ALTER TABLE subscription_plans DROP COLUMN is_active;
ALTER TABLE subscription_plans DROP COLUMN billing_cycle;
ALTER TABLE subscription_plans DROP COLUMN price;
ALTER TABLE subscription_plans DROP COLUMN name;

-- 6. refunds
ALTER TABLE refunds DROP COLUMN status;
ALTER TABLE refunds DROP COLUMN reason;
ALTER TABLE refunds DROP COLUMN amount;
ALTER TABLE refunds DROP COLUMN payment_id;

-- ============================================================
-- End of rollback v1
-- ============================================================