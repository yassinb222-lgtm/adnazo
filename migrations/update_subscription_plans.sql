-- Migration: update_subscription_plans
-- Adds missing columns to subscription_plans table for complete subscription management

-- Add max_products column
ALTER TABLE subscription_plans ADD COLUMN max_products INTEGER DEFAULT 5;

-- Add max_brands column
ALTER TABLE subscription_plans ADD COLUMN max_brands INTEGER DEFAULT 1;

-- Add verification_access column
ALTER TABLE subscription_plans ADD COLUMN verification_access BOOLEAN DEFAULT 0;

-- Add duration_days column (billing cycle)
ALTER TABLE subscription_plans ADD COLUMN duration_days INTEGER DEFAULT 30;

-- Add is_active column
ALTER TABLE subscription_plans ADD COLUMN is_active BOOLEAN DEFAULT 1;

-- Add description column
ALTER TABLE subscription_plans ADD COLUMN description TEXT;

-- Update existing plans with new limits
UPDATE subscription_plans SET 
    max_products = 3,
    max_brands = 1,
    verification_access = 0,
    duration_days = 30,
    description = 'Perfect for getting started with basic features'
WHERE name = 'Free';

UPDATE subscription_plans SET 
    max_products = 20,
    max_brands = 3,
    verification_access = 0,
    duration_days = 30,
    description = 'Great for small businesses and individual advertisers'
WHERE name = 'Starter';

UPDATE subscription_plans SET 
    max_products = 100,
    max_brands = 10,
    verification_access = 1,
    duration_days = 30,
    description = 'Ideal for growing businesses with advanced needs'
WHERE name = 'Professional';

UPDATE subscription_plans SET 
    max_products = 1000,
    max_brands = 50,
    verification_access = 1,
    duration_days = 30,
    description = 'Complete solution for large enterprises and agencies'
WHERE name = 'Enterprise';

-- Add auto_renew column to subscriptions
ALTER TABLE subscriptions ADD COLUMN auto_renew BOOLEAN DEFAULT 0;

-- Add updated_at column to subscriptions
ALTER TABLE subscriptions ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_end_date ON subscriptions(end_date);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);