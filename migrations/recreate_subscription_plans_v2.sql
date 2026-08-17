-- Migration: recreate_subscription_plans_v2
-- Recreates the subscription_plans table with the new schema

DROP TABLE IF EXISTS subscription_plans;

CREATE TABLE subscription_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    price DECIMAL(10,2),
    billing_cycle VARCHAR(20),
    ads_limit INTEGER,
    featured_ads_limit INTEGER,
    sponsored_ads_limit INTEGER,
    analytics_access BOOLEAN DEFAULT 0,
    verification_access BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_subscription_plans_name ON subscription_plans(name);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_billing_cycle ON subscription_plans(billing_cycle);

-- Seed the 4 plans
INSERT INTO subscription_plans (name, price, billing_cycle, ads_limit, featured_ads_limit, sponsored_ads_limit, analytics_access, verification_access) VALUES
('Free', 0.00, 'monthly', 10, 0, 0, 0, 0),
('Starter', 29.00, 'monthly', 100, 5, 2, 1, 0),
('Professional', 79.00, 'monthly', 500, 20, 10, 1, 1),
('Enterprise', 199.00, 'monthly', 999999, 100, 50, 1, 1);

INSERT INTO subscription_plans (name, price, billing_cycle, ads_limit, featured_ads_limit, sponsored_ads_limit, analytics_access, verification_access) VALUES
('Free', 0.00, 'yearly', 10, 0, 0, 0, 0),
('Starter', 290.00, 'yearly', 100, 5, 2, 1, 0),
('Professional', 790.00, 'yearly', 500, 20, 10, 1, 1),
('Enterprise', 1990.00, 'yearly', 999999, 100, 50, 1, 1);