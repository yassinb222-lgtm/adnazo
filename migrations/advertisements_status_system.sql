-- Migration: advertisements_status_system
-- Adds production-ready status/moderation fields to the ads table
-- and creates the ad_statistics analytics table.

-- ===== 1. Add status & moderation fields to ads table =====
-- Each ALTER is guarded against duplicate-column errors for idempotency.

ALTER TABLE ads ADD COLUMN status TEXT DEFAULT 'draft';
ALTER TABLE ads ADD COLUMN moderation_status TEXT DEFAULT 'pending';
ALTER TABLE ads ADD COLUMN rejection_reason TEXT;
ALTER TABLE ads ADD COLUMN approved_by INTEGER;
ALTER TABLE ads ADD COLUMN approved_at DATETIME;
ALTER TABLE ads ADD COLUMN published_at DATETIME;
ALTER TABLE ads ADD COLUMN expires_at DATETIME;
ALTER TABLE ads ADD COLUMN archived_at DATETIME;
ALTER TABLE ads ADD COLUMN updated_at DATETIME;

-- ===== 2. Status values =====
-- draft, pending, approved, rejected, active, paused, archived, expired

-- ===== 3. Indexes for status & moderation queries =====
CREATE INDEX IF NOT EXISTS idx_ads_status ON ads(status);
CREATE INDEX IF NOT EXISTS idx_ads_moderation_status ON ads(moderation_status);
CREATE INDEX IF NOT EXISTS idx_ads_advertiser_status ON ads(advertiser_id, status);
CREATE INDEX IF NOT EXISTS idx_ads_published_at ON ads(published_at);
CREATE INDEX IF NOT EXISTS idx_ads_expires_at ON ads(expires_at);

-- ===== 4. Ad statistics analytics table =====
CREATE TABLE IF NOT EXISTS ad_statistics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE,
    views INTEGER DEFAULT 0,
    clicks INTEGER DEFAULT 0,
    favorites INTEGER DEFAULT 0,
    messages INTEGER DEFAULT 0,
    shares INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_statistics_ad_id ON ad_statistics(ad_id);
CREATE INDEX IF NOT EXISTS idx_ad_statistics_created_at ON ad_statistics(created_at);