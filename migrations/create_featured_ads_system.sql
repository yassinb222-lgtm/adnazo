-- Migration: create_featured_ads_system
-- Creates comprehensive featured ads system with promotions, analytics, and admin controls

-- ===== Featured Ads Promotions Table =====
CREATE TABLE IF NOT EXISTS featured_promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    promotion_type VARCHAR(50) NOT NULL, -- 'sponsored', 'premium', 'homepage'
    duration_days INTEGER NOT NULL, -- 1, 7, or 30 days
    start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_date DATETIME NOT NULL,
    status VARCHAR(30) DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'active', 'expired'
    admin_notes TEXT,
    reviewed_by INTEGER,
    reviewed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(ad_id) REFERENCES ads(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(reviewed_by) REFERENCES users(id)
);

-- ===== Featured Ads Analytics Table =====
CREATE TABLE IF NOT EXISTS featured_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    promotion_id INTEGER NOT NULL,
    ad_id INTEGER NOT NULL,
    views INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    favorites INTEGER DEFAULT 0,
    shares INTEGER DEFAULT 0,
    date DATE DEFAULT CURRENT_DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(promotion_id) REFERENCES featured_promotions(id) ON DELETE CASCADE,
    FOREIGN KEY(ad_id) REFERENCES ads(id) ON DELETE CASCADE,
    UNIQUE(promotion_id, date)
);

-- ===== Pricing Configuration Table =====
CREATE TABLE IF NOT EXISTS featured_pricing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    promotion_type VARCHAR(50) NOT NULL,
    duration_days INTEGER NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'MAD',
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(promotion_type, duration_days)
);

-- ===== Seed Pricing Data =====
INSERT OR IGNORE INTO featured_pricing (promotion_type, duration_days, price) VALUES
('sponsored', 1, 50.00),
('sponsored', 7, 300.00),
('sponsored', 30, 1200.00),
('premium', 1, 100.00),
('premium', 7, 600.00),
('premium', 30, 2400.00),
('homepage', 1, 150.00),
('homepage', 7, 900.00),
('homepage', 30, 3600.00);

-- ===== Indexes =====
CREATE INDEX IF NOT EXISTS idx_featured_promotions_ad_id ON featured_promotions(ad_id);
CREATE INDEX IF NOT EXISTS idx_featured_promotions_user_id ON featured_promotions(user_id);
CREATE INDEX IF NOT EXISTS idx_featured_promotions_status ON featured_promotions(status);
CREATE INDEX IF NOT EXISTS idx_featured_promotions_end_date ON featured_promotions(end_date);
CREATE INDEX IF NOT EXISTS idx_featured_promotions_type ON featured_promotions(promotion_type);
CREATE INDEX IF NOT EXISTS idx_featured_analytics_promotion_id ON featured_analytics(promotion_id);
CREATE INDEX IF NOT EXISTS idx_featured_analytics_ad_id ON featured_analytics(ad_id);
CREATE INDEX IF NOT EXISTS idx_featured_analytics_date ON featured_analytics(date);