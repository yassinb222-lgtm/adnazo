-- Brand Followers Table
-- Tracks which users follow which brands
CREATE TABLE IF NOT EXISTS brand_followers (
    id SERIAL PRIMARY KEY,
    brand_id INT REFERENCES brands(id),
    user_id INT REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_brand_followers_brand_id ON brand_followers(brand_id);
CREATE INDEX IF NOT EXISTS idx_brand_followers_user_id ON brand_followers(user_id);
