-- Add gender targeting to ads table
ALTER TABLE ads ADD COLUMN gender_target VARCHAR(20) DEFAULT 'all';

-- Index for gender targeting queries
CREATE INDEX IF NOT EXISTS idx_ads_gender_target ON ads(gender_target);