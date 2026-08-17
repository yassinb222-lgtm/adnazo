CREATE INDEX idx_products_category
ON products(category);

CREATE INDEX idx_products_brand
ON products(brand_id);

CREATE INDEX idx_products_created
ON products(created_at);