-- Migration: create_imported_ads_table
-- Creates imported_ads table to store ads imported from various platforms

CREATE TABLE IF NOT EXISTS imported_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER,
    source_platform VARCHAR(100),
    source_url TEXT,
    ad_title TEXT,
    ad_description TEXT,
    advertiser_name VARCHAR(255),
    country VARCHAR(100),
    city VARCHAR(100),
    status VARCHAR(30),
    import_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (source_id) REFERENCES ad_sources(id)
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_imported_ads_source_id ON imported_ads(source_id);
CREATE INDEX IF NOT EXISTS idx_imported_ads_platform ON imported_ads(source_platform);
CREATE INDEX IF NOT EXISTS idx_imported_ads_country ON imported_ads(country);
CREATE INDEX IF NOT EXISTS idx_imported_ads_city ON imported_ads(city);
CREATE INDEX IF NOT EXISTS idx_imported_ads_status ON imported_ads(status);
CREATE INDEX IF NOT EXISTS idx_imported_ads_import_date ON imported_ads(import_date);