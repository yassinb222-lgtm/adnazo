-- Enterprise Mobile Backend System
-- Creates tables for mobile app support, device management, push notifications, deep linking, QR codes, analytics, force update, offline sync, and mobile messaging

-- ===== Mobile Devices =====
CREATE TABLE IF NOT EXISTS mobile_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_uuid TEXT,
    device_name VARCHAR(255),
    platform VARCHAR(50),
    app_version VARCHAR(50),
    last_seen DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile Auth Tokens =====
CREATE TABLE IF NOT EXISTS mobile_auth_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id VARCHAR(255),
    access_token TEXT,
    refresh_token TEXT,
    expires_at DATETIME,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile Push Tokens =====
CREATE TABLE IF NOT EXISTS mobile_push_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id INTEGER,
    fcm_token TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== FCM Tokens =====
CREATE TABLE IF NOT EXISTS fcm_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id VARCHAR(255),
    fcm_token TEXT UNIQUE,
    platform VARCHAR(20),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Deep Links =====
CREATE TABLE IF NOT EXISTS deep_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    link_code VARCHAR(100) UNIQUE,
    target_type VARCHAR(20), -- 'product', 'ad', 'brand', 'store'
    target_id INTEGER,
    url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== QR Codes =====
CREATE TABLE IF NOT EXISTS qr_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    qr_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile Analytics =====
CREATE TABLE IF NOT EXISTS mobile_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id INTEGER,
    event_name VARCHAR(255),
    event_value TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile App Versions =====
CREATE TABLE IF NOT EXISTS mobile_app_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform VARCHAR(50),
    current_version VARCHAR(50),
    minimum_version VARCHAR(50),
    force_update INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== App Versions =====
CREATE TABLE IF NOT EXISTS app_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform VARCHAR(20), -- 'android', 'ios'
    min_version VARCHAR(20),
    latest_version VARCHAR(20),
    update_url TEXT,
    is_force_update INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Offline Cache =====
CREATE TABLE IF NOT EXISTS offline_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    cache_type VARCHAR(20), -- 'ads', 'products', 'messages'
    cache_data TEXT,
    last_synced_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile Sync Logs =====
CREATE TABLE IF NOT EXISTS mobile_sync_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_id INTEGER,
    sync_type VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Mobile Messages =====
CREATE TABLE IF NOT EXISTS mobile_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    message_type VARCHAR(20), -- 'in_app_notification', 'in_app_message'
    title VARCHAR(255),
    body TEXT,
    data TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed App Versions =====
INSERT OR IGNORE INTO app_versions (platform, min_version, latest_version, update_url, is_force_update) VALUES
('android', '1.0.0', '1.0.0', 'https://play.google.com/store/apps', 0),
('ios', '1.0.0', '1.0.0', 'https://apps.apple.com/app', 0);