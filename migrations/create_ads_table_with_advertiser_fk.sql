CREATE TABLE ads (
    id SERIAL PRIMARY KEY,
    advertiser_id INT REFERENCES advertisers(id),
    title VARCHAR(255),
    description TEXT,
    image_url TEXT,
    video_url TEXT,
    category VARCHAR(100),
    country VARCHAR(100),
    city VARCHAR(100),
    platform VARCHAR(100),
    status VARCHAR(30),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
