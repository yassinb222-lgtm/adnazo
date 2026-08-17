-- Migration: create_global_platform (Phase 15.5)
-- Localization, currency history, regions, translations, tax zones

CREATE TABLE IF NOT EXISTS translation_strings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    namespace TEXT DEFAULT 'app',
    translation_key TEXT NOT NULL,
    locale TEXT NOT NULL,
    value TEXT NOT NULL,
    version INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(namespace, translation_key, locale)
);

CREATE TABLE IF NOT EXISTS translation_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    translation_id INTEGER NOT NULL,
    version INTEGER NOT NULL,
    value TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (translation_id) REFERENCES translation_strings(id)
);

CREATE TABLE IF NOT EXISTS currency_rate_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    base_currency TEXT NOT NULL,
    target_currency TEXT NOT NULL,
    rate REAL NOT NULL,
    rate_date DATE NOT NULL,
    source TEXT DEFAULT 'sync',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(base_currency, target_currency, rate_date)
);

CREATE TABLE IF NOT EXISTS seller_currency_prefs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    base_currency TEXT DEFAULT 'MAD',
    display_currencies TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS global_regions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    continent TEXT NOT NULL,
    country_code TEXT NOT NULL,
    country_name TEXT NOT NULL,
    state_code TEXT,
    state_name TEXT,
    city_name TEXT,
    timezone TEXT,
    tax_zone TEXT,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tax_zone_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_code TEXT NOT NULL,
    region_code TEXT,
    tax_type TEXT NOT NULL,
    rate REAL NOT NULL,
    digital_services INTEGER DEFAULT 0,
    description TEXT,
    effective_from DATE,
    effective_to DATE,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS localization_analytics_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    metric_date DATE NOT NULL UNIQUE,
    language_usage TEXT,
    country_usage TEXT,
    currency_usage TEXT,
    regional_revenue TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_translation_strings_locale ON translation_strings(locale);
CREATE INDEX IF NOT EXISTS idx_currency_rate_history_date ON currency_rate_history(rate_date);
CREATE INDEX IF NOT EXISTS idx_global_regions_country ON global_regions(country_code);
CREATE INDEX IF NOT EXISTS idx_tax_zone_rules_country ON tax_zone_rules(country_code);
