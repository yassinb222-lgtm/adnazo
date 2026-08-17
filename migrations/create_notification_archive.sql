-- Migration: create_notification_archive
-- Creates the notification_archive table

CREATE TABLE IF NOT EXISTS notification_archive (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    notification_id INTEGER,
    user_id INTEGER,
    archived_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notification_archive_notification_id ON notification_archive(notification_id);
CREATE INDEX IF NOT EXISTS idx_notification_archive_user_id ON notification_archive(user_id);