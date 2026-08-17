-- Migration: create_revenue_platform (Phase 15.4)
-- Advertising campaigns, sponsored ads, promotions, revenue metrics

CREATE TABLE IF NOT EXISTS ad_campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    store_id INTEGER,
    ad_id INTEGER,
    name TEXT NOT NULL,
    campaign_type TEXT DEFAULT 'sponsored',
    pricing_model TEXT DEFAULT 'cpc',
    status TEXT DEFAULT 'active',
    budget_total REAL DEFAULT 0,
    budget_spent REAL DEFAULT 0,
    daily_limit REAL DEFAULT 0,
    daily_spent REAL DEFAULT 0,
    bid_amount REAL DEFAULT 0.50,
    target_categories TEXT,
    target_geo TEXT,
    target_devices TEXT,
    target_audience TEXT,
    starts_at DATETIME,
    ends_at DATETIME,
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    conversions INTEGER DEFAULT 0,
    revenue REAL DEFAULT 0,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sponsored_placements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    placement_type TEXT NOT NULL,
    entity_id INTEGER,
    boost_score REAL DEFAULT 1.0,
    is_active INTEGER DEFAULT 1,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id)
);

CREATE TABLE IF NOT EXISTS campaign_performance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL,
    metric_date DATE NOT NULL,
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    conversions INTEGER DEFAULT 0,
    spend REAL DEFAULT 0,
    revenue REAL DEFAULT 0,
    ctr REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(campaign_id, metric_date),
    FOREIGN KEY (campaign_id) REFERENCES ad_campaigns(id)
);

CREATE TABLE IF NOT EXISTS seller_promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    store_id INTEGER NOT NULL,
    owner_id INTEGER NOT NULL,
    promotion_type TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    price_paid REAL DEFAULT 0,
    priority_boost REAL DEFAULT 1.0,
    starts_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS revenue_metrics_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_date DATE NOT NULL UNIQUE,
    subscription_revenue REAL DEFAULT 0,
    advertising_revenue REAL DEFAULT 0,
    featured_revenue REAL DEFAULT 0,
    promotion_revenue REAL DEFAULT 0,
    order_revenue REAL DEFAULT 0,
    total_revenue REAL DEFAULT 0,
    new_customers INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_campaigns_owner ON ad_campaigns(owner_id);
CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status ON ad_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_sponsored_placements_campaign ON sponsored_placements(campaign_id);
CREATE INDEX IF NOT EXISTS idx_seller_promotions_store ON seller_promotions(store_id);
CREATE INDEX IF NOT EXISTS idx_campaign_performance_date ON campaign_performance(metric_date);
