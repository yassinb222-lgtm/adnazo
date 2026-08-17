-- Migration: create_ads_table
-- Creates the `ads` table to store ad metadata for the Ads Store

CREATE TABLE ads (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    image_url TEXT,
    advertiser_name VARCHAR(255),
    platform VARCHAR(50),
    country VARCHAR(100),
    category VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
