-- Advertisement Version History Table
-- Stores snapshots of ad data whenever an ad is created or modified
CREATE TABLE IF NOT EXISTS ad_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INT REFERENCES ads(id),
    title VARCHAR(255),
    description TEXT,
    image_url TEXT,
    video_url TEXT,
    version_number INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_versions_ad_id ON ad_versions(ad_id);
CREATE INDEX IF NOT EXISTS idx_ad_versions_created_at ON ad_versions(created_at);