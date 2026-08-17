-- Migration: recreate_notification_delivery_logs_v2
-- Recreates the notification_delivery_logs table with the new schema

DROP TABLE IF EXISTS notification_delivery_logs;

CREATE TABLE notification_delivery_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    notification_id INTEGER,
    delivery_type VARCHAR(30),
    status VARCHAR(30),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_notification_id ON notification_delivery_logs(notification_id);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_delivery_type ON notification_delivery_logs(delivery_type);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_status ON notification_delivery_logs(status);