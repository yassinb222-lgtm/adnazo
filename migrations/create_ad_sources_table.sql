-- Migration: create_ad_sources_table
-- Creates ad_sources table to store advertising platform sources

CREATE TABLE IF NOT EXISTS ad_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100),
    api_url TEXT,
    status VARCHAR(30)
);

-- Create index for status
CREATE INDEX IF NOT EXISTS idx_ad_sources_status ON ad_sources(status);