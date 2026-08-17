-- Enterprise Advertising Network
-- Creates tables for campaigns, sponsored ads, premium ads, and ad performance

-- ===== Campaigns =====
CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    name VARCHAR(255),
    campaign_type VARCHAR(50),
    budget DECIMAL(12,2),
    daily_budget DECIMAL(12,2),
    spent DECIMAL(12,2) DEFAULT 0,
    status VARCHAR(30) DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Campaign Ads =====
CREATE TABLE IF NOT EXISTS campaign_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER,
    ad_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Sponsored Ads =====
CREATE TABLE IF NOT EXISTS sponsored_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    placement VARCHAR(30), -- 'homepage', 'category', 'search'
    category VARCHAR(100),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Premium Ads =====
CREATE TABLE IF NOT EXISTS premium_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    premium_level INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Ad Impressions =====
CREATE TABLE IF NOT EXISTS ad_impressions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    user_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Ad Clicks =====
CREATE TABLE IF NOT EXISTS ad_clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    user_id INTEGER,
    cost DECIMAL(10,2) DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Ad Performance =====
CREATE TABLE IF NOT EXISTS ad_performance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER,
    ad_id INTEGER,
    impressions INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    conversions INTEGER DEFAULT 0,
    conversion_type VARCHAR(20), -- 'lead', 'call', 'website_visit', 'purchase'
    cost DECIMAL(10,2) DEFAULT 0,
    date DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Ad Conversions =====
CREATE TABLE IF NOT EXISTS ad_conversions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    campaign_id INTEGER,
    user_id INTEGER,
    conversion_type VARCHAR(50),
    conversion_value DECIMAL(12,2),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Advertiser Billing =====
CREATE TABLE IF NOT EXISTS advertiser_billing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advertiser_id INTEGER,
    campaign_id INTEGER,
    amount DECIMAL(12,2),
    billing_type VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
