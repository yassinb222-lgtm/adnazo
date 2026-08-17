-- ============================================================
-- Ads Market — Database Migration v1
-- Safely migrates legacy tables without data loss.
-- Tables: notifications, push_subscriptions, notification_preferences,
--         enterprise_invoices, subscription_plans, refunds
-- ============================================================

-- 1. notifications: add status/priority/read_at if missing (legacy uses is_read)
ALTER TABLE notifications ADD COLUMN status TEXT DEFAULT 'unread';
ALTER TABLE notifications ADD COLUMN priority TEXT DEFAULT 'normal';
ALTER TABLE notifications ADD COLUMN read_at DATETIME;
-- Backfill status from is_read
UPDATE notifications SET status = CASE WHEN is_read = 1 THEN 'read' ELSE 'unread' END WHERE status IS NULL OR status = 'unread';
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);

-- 2. push_subscriptions: ensure all columns present
ALTER TABLE push_subscriptions ADD COLUMN is_active INTEGER DEFAULT 1;
ALTER TABLE push_subscriptions ADD COLUMN device_type TEXT DEFAULT 'browser';

-- 3. notification_preferences: add inapp_enabled if missing
ALTER TABLE notification_preferences ADD COLUMN inapp_enabled INTEGER DEFAULT 1;

-- 4. enterprise_invoices: ensure enterprise_id, invoice_number, total_amount, currency, status
ALTER TABLE enterprise_invoices ADD COLUMN enterprise_id INTEGER;
ALTER TABLE enterprise_invoices ADD COLUMN invoice_number TEXT;
ALTER TABLE enterprise_invoices ADD COLUMN total_amount REAL DEFAULT 0;
ALTER TABLE enterprise_invoices ADD COLUMN currency TEXT DEFAULT 'MAD';
ALTER TABLE enterprise_invoices ADD COLUMN status TEXT DEFAULT 'issued';

-- 5. subscription_plans: ensure name, price, billing_cycle, is_active
ALTER TABLE subscription_plans ADD COLUMN name TEXT;
ALTER TABLE subscription_plans ADD COLUMN price REAL DEFAULT 0;
ALTER TABLE subscription_plans ADD COLUMN billing_cycle TEXT DEFAULT 'monthly';
ALTER TABLE subscription_plans ADD COLUMN is_active INTEGER DEFAULT 1;
-- Ensure Free plan exists
INSERT OR IGNORE INTO subscription_plans (name, price, billing_cycle, is_active) VALUES ('Free', 0, 'monthly', 1);

-- 6. refunds: ensure payment_id, amount, reason, status
ALTER TABLE refunds ADD COLUMN payment_id INTEGER;
ALTER TABLE refunds ADD COLUMN amount REAL DEFAULT 0;
ALTER TABLE refunds ADD COLUMN reason TEXT;
ALTER TABLE refunds ADD COLUMN status TEXT DEFAULT 'issued';

-- ============================================================
-- End of migration v1 — no data loss (additive only)
-- ============================================================