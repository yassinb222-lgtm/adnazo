CREATE TABLE user_views (

    id SERIAL PRIMARY KEY,

    user_id INT REFERENCES users(id),

    ad_id INT REFERENCES ads(id),

    viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

);