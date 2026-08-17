-- Migration: create_analytics_foundation
-- Phase 14.5 — Analytics & Business Intelligence Foundation
-- Additive only — uses existing analytics_events table (no modification)

CREATE TABLE IF NOT EXISTS analytics_daily_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_date DATE NOT NULL,
    metric_name TEXT NOT NULL,
    metric_value REAL NOT NULL DEFAULT 0,
    dimensions TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(metric_date, metric_name)
);

CREATE INDEX IF NOT EXISTS idx_analytics_daily_date ON analytics_daily_metrics(metric_date);
CREATE INDEX IF NOT EXISTS idx_analytics_daily_name ON analytics_daily_metrics(metric_name);

CREATE TABLE IF NOT EXISTS analytics_revenue_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_date DATE NOT NULL UNIQUE,
    total_revenue REAL DEFAULT 0,
    transaction_count INTEGER DEFAULT 0,
    subscription_revenue REAL DEFAULT 0,
    refund_amount REAL DEFAULT 0,
    average_order_value REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_analytics_revenue_date ON analytics_revenue_metrics(metric_date);

CREATE TABLE IF NOT EXISTS analytics_user_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_date DATE NOT NULL UNIQUE,
    dau INTEGER DEFAULT 0,
    wau INTEGER DEFAULT 0,
    mau INTEGER DEFAULT 0,
    new_registrations INTEGER DEFAULT 0,
    active_users INTEGER DEFAULT 0,
    retention_rate REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_analytics_user_date ON analytics_user_metrics(metric_date);
