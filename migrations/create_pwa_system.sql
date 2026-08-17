-- PWA & Mobile API System Database Schema

-- Push Notification Subscriptions
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    endpoint TEXT UNIQUE NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    device_info TEXT,
    user_agent TEXT,
    platform TEXT,
    is_active BOOLEAN DEFAULT true,
    last_notified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint ON push_subscriptions(endpoint);

-- Installed Devices Tracking
CREATE TABLE IF NOT EXISTS installed_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_type TEXT,
    device_model TEXT,
    platform TEXT,
    os_version TEXT,
    browser TEXT,
    screen_size TEXT,
    language TEXT,
    is_standalone BOOLEAN DEFAULT false,
    is_tablet BOOLEAN DEFAULT false,
    is_mobile BOOLEAN DEFAULT false,
    app_version TEXT,
    last_active_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    first_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    install_source TEXT,
    uninstalled_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_installed_devices_user ON installed_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_installed_devices_device_type ON installed_devices(device_type);
CREATE INDEX IF NOT EXISTS idx_installed_devices_platform ON installed_devices(platform);

-- Mobile Traffic Tracking
CREATE TABLE IF NOT EXISTS mobile_traffic (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    device_type TEXT,
    platform TEXT,
    page_path TEXT,
    event_type TEXT,
    screen_size TEXT,
    is_standalone BOOLEAN DEFAULT false,
    session_id TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_mobile_traffic_user ON mobile_traffic(user_id);
CREATE INDEX IF NOT EXISTS idx_mobile_traffic_device ON mobile_traffic(device_type);
CREATE INDEX IF NOT EXISTS idx_mobile_traffic_timestamp ON mobile_traffic(timestamp);

-- API Access Tokens for Mobile Apps
CREATE TABLE IF NOT EXISTS api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    token_type TEXT DEFAULT 'mobile',
    device_id TEXT,
    platform TEXT,
    app_version TEXT,
    expires_at TIMESTAMP,
    last_used_at TIMESTAMP,
    revoked BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_api_tokens_token ON api_tokens(token);

-- PWA Analytics Events
CREATE TABLE IF NOT EXISTS pwa_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    event_type TEXT NOT NULL,
    event_data TEXT,
    device_info TEXT,
    session_id TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pwa_analytics_event ON pwa_analytics(event_type);
CREATE INDEX IF NOT EXISTS idx_pwa_analytics_timestamp ON pwa_analytics(timestamp);

-- Push Notification Logs
CREATE TABLE IF NOT EXISTS push_notification_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subscription_id INTEGER,
    notification_type TEXT,
    title TEXT,
    body TEXT,
    data TEXT,
    status TEXT,
    error_message TEXT,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    delivered_at TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subscription_id) REFERENCES push_subscriptions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_push_logs_user ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_type ON push_notification_logs(notification_type);