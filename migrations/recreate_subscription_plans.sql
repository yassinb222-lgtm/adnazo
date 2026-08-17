-- Migration: recreate_subscription_plans
-- Recreates subscription_plans table with the exact schema specified

-- Drop existing table
DROP TABLE IF EXISTS subscription_plans;

-- Create subscription_plans table with exact schema
CREATE TABLE subscription_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    price DECIMAL(10,2),
    max_ads INTEGER,
    max_products INTEGER,
    max_brands INTEGER,
    featured_ads_limit INTEGER,
    analytics_access INTEGER DEFAULT 0,
    verification_access INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Seed the plans
INSERT INTO subscription_plans (name, price, max_ads, max_products, max_brands, featured_ads_limit, analytics_access, verification_access)
VALUES
('Free', 0, 3, 3, 1, 0, 0, 0),
('Starter', 99, 20, 20, 3, 2, 1, 0),
('Professional', 299, 100, 100, 10, 10, 1, 1),
('Enterprise', 999, 1000, 1000, 50, 100, 1, 1);