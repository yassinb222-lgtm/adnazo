-- ============================================================
-- Adnazo Discovery MVP — Discovery Database Schema
-- Phase 17.1
--
-- NOTE: The Adnazo runtime database is SQLite (better-sqlite3,
-- see db.js). This migration therefore uses SQLite-compatible
-- syntax (INTEGER PRIMARY KEY AUTOINCREMENT) rather than the
-- Postgres-style SERIAL used by some legacy intent migrations.
--
-- All CREATE statements are idempotent (IF NOT EXISTS).
-- ============================================================

-- ------------------------------------------------------------------
-- ad_index — unified, normalized advertisement index.
-- Sources: adnazo marketplace, adnazo stores, meta ad library,
--          google ads transparency (legal/licensed data only).
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ad_index (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    external_id      TEXT NOT NULL,
    source_platform  TEXT NOT NULL,           -- adnazo | adnazo_store | meta | google
    advertiser_name  TEXT,
    ad_title         TEXT,
    ad_description   TEXT,
    category         TEXT,
    subcategory      TEXT,
    country          TEXT,
    city             TEXT,
    gender           TEXT,
    media_url        TEXT,
    destination_url  TEXT,
    publication_date TEXT,
    status           TEXT DEFAULT 'active',
    source_url       TEXT,
    attribution      TEXT DEFAULT '',
    license          TEXT DEFAULT 'platform_terms',
    created_at       TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at       TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (source_platform, external_id)
);

-- Search-optimized indexes.
CREATE INDEX IF NOT EXISTS idx_ad_index_platform      ON ad_index(source_platform);
CREATE INDEX IF NOT EXISTS idx_ad_index_country       ON ad_index(country);
CREATE INDEX IF NOT EXISTS idx_ad_index_city          ON ad_index(city);
CREATE INDEX IF NOT EXISTS idx_ad_index_category      ON ad_index(category);
CREATE INDEX IF NOT EXISTS idx_ad_index_subcategory   ON ad_index(subcategory);
CREATE INDEX IF NOT EXISTS idx_ad_index_gender        ON ad_index(gender);
CREATE INDEX IF NOT EXISTS idx_ad_index_status        ON ad_index(status);
CREATE INDEX IF NOT EXISTS idx_ad_index_pub_date      ON ad_index(publication_date);
CREATE INDEX IF NOT EXISTS idx_ad_index_platform_city ON ad_index(source_platform, city, status);
CREATE INDEX IF NOT EXISTS idx_ad_index_cat_city      ON ad_index(category, city, status);
CREATE INDEX IF NOT EXISTS idx_ad_index_title         ON ad_index(ad_title);

-- ------------------------------------------------------------------
-- ad_sources — registry of compliant discovery data sources.
-- (Replaces/complements the legacy ad_sources metadata table.)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ad_sources (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key      TEXT NOT NULL UNIQUE,        -- meta, google, adnazo, adnazo_store
    display_name    TEXT,
    category        TEXT DEFAULT 'social',
    api_url         TEXT,
    attribution     TEXT,
    access_status   TEXT DEFAULT 'legal',
    rate_limit_per_min INTEGER DEFAULT 0,
    is_active       BOOLEAN DEFAULT true,
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_sources_active ON ad_sources(is_active);

-- ------------------------------------------------------------------
-- ad_search_logs — analytics: search events.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ad_search_logs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    query         TEXT,
    country       TEXT,
    city          TEXT,
    category      TEXT,
    gender        TEXT,
    platform      TEXT,
    date_range    TEXT,
    results_count INTEGER DEFAULT 0,
    session_id    TEXT,
    created_at    TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_search_logs_created ON ad_search_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_ad_search_logs_city     ON ad_search_logs(city);
CREATE INDEX IF NOT EXISTS idx_ad_search_logs_category ON ad_search_logs(category);
CREATE INDEX IF NOT EXISTS idx_ad_search_logs_platform ON ad_search_logs(platform);

-- ------------------------------------------------------------------
-- ad_recovery_events — analytics + relevance feedback for recovery.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ad_recovery_events (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    query           TEXT,
    country         TEXT,
    city            TEXT,
    category        TEXT,
    gender          TEXT,
    platform        TEXT,
    date_range      TEXT,
    candidates_count INTEGER DEFAULT 0,
    selected_ad_id  INTEGER,
    outcome         TEXT DEFAULT 'pending',      -- pending | confirmed | dismissed | failed
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ad_recovery_created  ON ad_recovery_events(created_at);
CREATE INDEX IF NOT EXISTS idx_ad_recovery_outcome  ON ad_recovery_events(outcome);
CREATE INDEX IF NOT EXISTS idx_ad_recovery_city     ON ad_recovery_events(city);
CREATE INDEX IF NOT EXISTS idx_ad_recovery_platform ON ad_recovery_events(platform);

-- ------------------------------------------------------------------
-- Seed the compliant source registry (legal data sources only).
-- ------------------------------------------------------------------
INSERT OR IGNORE INTO ad_sources (source_key, display_name, category, attribution, access_status, rate_limit_per_min, is_active) VALUES
    ('adnazo',        'Adnazo Marketplace',   'marketplace', 'Adnazo',                     'legal', 0,    1),
    ('adnazo_store',  'Adnazo Stores',        'marketplace', 'Adnazo',                     'legal', 0,    1),
    ('meta',          'Meta Ad Library',      'social',      'Meta Ad Library (licensed)', 'legal', 60,   1),
    ('google',        'Google Ads Transparency', 'search',   'Google Ads Transparency (licensed)', 'legal', 30, 1);