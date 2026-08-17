-- ============================================================
-- Adnazo Discovery Connectors — Phase 17.2
-- Legal external ad-library connectors.
--
-- Additive only. All statements idempotent (IF NOT EXISTS).
-- NO scraping. Official APIs / public transparency sources only.
-- ============================================================

-- ------------------------------------------------------------------
-- discovery_sources — registry of external legal ad sources.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_sources (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key          TEXT NOT NULL UNIQUE,
    display_name        TEXT,
    kind                TEXT DEFAULT 'transparency',
    api_url             TEXT,
    attribution_required INTEGER DEFAULT 1,
    rate_limit_per_min  INTEGER DEFAULT 0,
    requires_api_key    INTEGER DEFAULT 1,
    is_active           INTEGER DEFAULT 1,
    created_at          TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_sources_active ON discovery_sources(is_active);

-- ------------------------------------------------------------------
-- discovery_sync_runs — one row per connector sync attempt.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_sync_runs (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key     TEXT NOT NULL,
    started_at     TEXT,
    finished_at    TEXT,
    status         TEXT DEFAULT 'running',   -- running | success | failed | partial | not_configured
    imported_count INTEGER DEFAULT 0,
    updated_count  INTEGER DEFAULT 0,
    removed_count  INTEGER DEFAULT 0,
    error_message  TEXT,
    duration_ms    INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_discovery_sync_runs_source ON discovery_sync_runs(source_key, started_at);
CREATE INDEX IF NOT EXISTS idx_discovery_sync_runs_status ON discovery_sync_runs(status);

-- ------------------------------------------------------------------
-- discovery_import_logs — per-imported-ad attribution + freshness.
-- Import timestamps live here so the `ad_index` read-model stays stable.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_import_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key          TEXT NOT NULL,
    source_platform     TEXT NOT NULL,
    external_id         TEXT NOT NULL,
    source_url          TEXT,
    advertiser_name     TEXT,
    import_timestamp    TEXT,
    last_sync_timestamp TEXT,
    status              TEXT DEFAULT 'active',
    entity_hash         TEXT,
    UNIQUE (source_platform, external_id)
);

CREATE INDEX IF NOT EXISTS idx_discovery_import_logs_source ON discovery_import_logs(source_platform);
CREATE INDEX IF NOT EXISTS idx_discovery_import_logs_status ON discovery_import_logs(status);
CREATE INDEX IF NOT EXISTS idx_discovery_import_logs_import ON discovery_import_logs(import_timestamp);

-- ------------------------------------------------------------------
-- discovery_source_health — rolling health snapshot per source.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_source_health (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    source_key          TEXT NOT NULL UNIQUE,
    status              TEXT DEFAULT 'not_configured', -- healthy | degraded | error | not_configured
    last_sync_at        TEXT,
    last_error          TEXT,
    consecutive_failures INTEGER DEFAULT 0,
    updated_at          TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_source_health_status ON discovery_source_health(status);

-- ------------------------------------------------------------------
-- Seed legal source registry. Only official/legal sources are present.
-- ------------------------------------------------------------------
INSERT OR IGNORE INTO discovery_sources
    (source_key, display_name, kind, api_url, attribution_required, rate_limit_per_min, requires_api_key, is_active) VALUES
    ('meta',   'Meta Ad Library',                 'transparency', 'https://graph.facebook.com/v19.0/ads_archive', 1, 60, 1, 1),
    ('google', 'Google Ads Transparency Center',  'transparency', 'https://adstransparency.google.com',          1, 30, 1, 1);