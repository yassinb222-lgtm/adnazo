-- Migration: create_search_indexes
-- Creates indexes for optimized search performance

-- Ads table indexes
CREATE INDEX IF NOT EXISTS idx_ads_title ON ads(title);
CREATE INDEX IF NOT EXISTS idx_ads_category ON ads(category);
CREATE INDEX IF NOT EXISTS idx_ads_country ON ads(country);
CREATE INDEX IF NOT EXISTS idx_ads_city ON ads(city);
CREATE INDEX IF NOT EXISTS idx_ads_platform ON ads(platform);
CREATE INDEX IF NOT EXISTS idx_ads_status ON ads(status);
CREATE INDEX IF NOT EXISTS idx_ads_advertiser ON ads(advertiser_id);

-- Products table indexes
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);

-- Brands table indexes
CREATE INDEX IF NOT EXISTS idx_brands_name ON brands(name);

-- Advertisers table indexes
CREATE INDEX IF NOT EXISTS idx_advertisers_company_name ON advertisers(company_name);
CREATE INDEX IF NOT EXISTS idx_advertisers_country ON advertisers(country);
CREATE INDEX IF NOT EXISTS idx_advertisers_city ON advertisers(city);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_ads_country_category ON ads(country, category);
CREATE INDEX IF NOT EXISTS idx_products_brand_category ON products(brand_id, category);