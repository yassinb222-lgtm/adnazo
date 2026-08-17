-- Migration: recreate_notification_preferences_v2
-- Recreates the notification_preferences table with the new schema

DROP TABLE IF EXISTS notification_preferences;

CREATE TABLE notification_preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    push_enabled BOOLEAN DEFAULT 1,
    email_enabled BOOLEAN DEFAULT 1,
    sms_enabled BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_id ON notification_preferences(user_id);