-- Brand Directory Table
CREATE TABLE IF NOT EXISTS brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255) UNIQUE,
    logo_url TEXT,
    website_url TEXT,
    description TEXT,
    country VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Brand followers table
CREATE TABLE IF NOT EXISTS brand_followers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INT REFERENCES brands(id),
    user_id INT REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_brands_name ON brands(name);
CREATE INDEX IF NOT EXISTS idx_brand_followers_brand_id ON brand_followers(brand_id);
CREATE INDEX IF NOT EXISTS idx_brand_followers_user_id ON brand_followers(user_id);