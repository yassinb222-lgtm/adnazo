-- Migration: recreate_trending_searches_v2
-- Recreates the trending_searches table with the new schema

DROP TABLE IF EXISTS trending_searches;

CREATE TABLE trending_searches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword VARCHAR(255),
    search_count INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_trending_searches_keyword ON trending_searches(keyword);
CREATE INDEX IF NOT EXISTS idx_trending_searches_search_count ON trending_searches(search_count DESC);