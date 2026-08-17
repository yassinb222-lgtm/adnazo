-- Migration: create_subscription_system
-- Creates subscription plans, user subscriptions, and payments tables
-- for the Ads Market monetization system.

-- ===== Subscription Plans =====
CREATE TABLE IF NOT EXISTS subscription_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    max_ads INTEGER NOT NULL,
    max_images INTEGER NOT NULL,
    featured_ads INTEGER DEFAULT 0,
    analytics_access BOOLEAN DEFAULT 0,
    priority_support BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Subscriptions =====
DROP TABLE IF EXISTS subscriptions;

CREATE TABLE subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_id INTEGER NOT NULL,
    start_date DATETIME,
    end_date DATETIME,
    status VARCHAR(30),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(plan_id) REFERENCES subscription_plans(id)
);

-- ===== Payments =====
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subscription_id INTEGER,
    amount DECIMAL(10,2),
    currency VARCHAR(10),
    payment_method VARCHAR(50),
    transaction_id VARCHAR(255),
    status VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== Seed Plans =====
INSERT INTO subscription_plans
(name,price,max_ads,max_images,featured_ads,analytics_access,priority_support)
VALUES
('Free',0,3,5,0,0,0),
('Starter',99,20,10,2,1,0),
('Professional',299,100,20,10,1,1),
('Enterprise',999,1000,50,100,1,1);
