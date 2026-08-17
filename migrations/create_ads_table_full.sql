-- Migration: create_ads_table_full
-- Creates a full-featured `ads` table if it does not already exist

CREATE TABLE IF NOT EXISTS ads (
 id SERIAL PRIMARY KEY,
 source VARCHAR(50),
 title VARCHAR(255),
 description TEXT,
 image_url TEXT,
 video_url TEXT,
 advertiser_name VARCHAR(255),
 country VARCHAR(100),
 city VARCHAR(100),
 category VARCHAR(100),
 platform VARCHAR(50),
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
