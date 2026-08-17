-- Migration: create_mobile_foundation
-- Phase 14.4 — Mobile API & Mobile Readiness Foundation
-- Additive only — no breaking changes to existing schema

-- Enhanced mobile device registry (extends existing mobile_devices usage)
CREATE TABLE IF NOT EXISTS mobile_devices_v2 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    device_id TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL,
    app_version TEXT,
    os_version TEXT,
    device_model TEXT,
    push_token TEXT,
    push_provider TEXT,
    is_active INTEGER DEFAULT 1,
    last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
    revoked_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mobile_devices_v2_user_id ON mobile_devices_v2(user_id);
CREATE INDEX IF NOT EXISTS idx_mobile_devices_v2_device_id ON mobile_devices_v2(device_id);
CREATE INDEX IF NOT EXISTS idx_mobile_devices_v2_active ON mobile_devices_v2(is_active);

-- Mobile sessions with refresh token rotation
CREATE TABLE IF NOT EXISTS mobile_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    device_id TEXT NOT NULL,
    access_token_hash TEXT NOT NULL,
    refresh_token_hash TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    refresh_expires_at DATETIME NOT NULL,
    is_active INTEGER DEFAULT 1,
    last_rotated_at DATETIME,
    ip_address TEXT,
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mobile_sessions_user_id ON mobile_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_mobile_sessions_device_id ON mobile_sessions(device_id);
CREATE INDEX IF NOT EXISTS idx_mobile_sessions_access_hash ON mobile_sessions(access_token_hash);
CREATE INDEX IF NOT EXISTS idx_mobile_sessions_refresh_hash ON mobile_sessions(refresh_token_hash);
CREATE INDEX IF NOT EXISTS idx_mobile_sessions_active ON mobile_sessions(is_active);

-- Push notification queue
CREATE TABLE IF NOT EXISTS push_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id TEXT,
    notification_type TEXT NOT NULL,
    title TEXT,
    body TEXT,
    payload TEXT,
    provider TEXT,
    status TEXT DEFAULT 'pending',
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 3,
    scheduled_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    sent_at DATETIME,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_push_notifications_user_id ON push_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_push_notifications_status ON push_notifications(status);
CREATE INDEX IF NOT EXISTS idx_push_notifications_type ON push_notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_push_notifications_scheduled ON push_notifications(scheduled_at);
