CREATE TABLE favorites (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id),
    ad_id INT REFERENCES ads(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
