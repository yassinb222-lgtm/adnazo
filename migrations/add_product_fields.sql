-- Migration: add_product_fields
-- Adds price, currency, country, status, views, favorites, website_url, sku, stock_quantity, min_order_quantity, and origin columns to products table

ALTER TABLE products ADD COLUMN price DECIMAL(10,2);
ALTER TABLE products ADD COLUMN currency VARCHAR(10);
ALTER TABLE products ADD COLUMN country VARCHAR(100);
ALTER TABLE products ADD COLUMN status VARCHAR(30);
ALTER TABLE products ADD COLUMN views INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN favorites INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN website_url TEXT;
ALTER TABLE products ADD COLUMN sku VARCHAR(100);
ALTER TABLE products ADD COLUMN stock_quantity INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN min_order_quantity INTEGER DEFAULT 1;
ALTER TABLE products ADD COLUMN origin VARCHAR(100);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
CREATE INDEX IF NOT EXISTS idx_products_currency ON products(currency);
CREATE INDEX IF NOT EXISTS idx_products_country ON products(country);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
CREATE INDEX IF NOT EXISTS idx_products_views ON products(views);
CREATE INDEX IF NOT EXISTS idx_products_favorites ON products(favorites);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock_quantity);
