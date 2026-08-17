-- Migration: create_discovery_platform (Phase 15.3)
-- Advanced search, history, synonyms, geo metadata

CREATE TABLE IF NOT EXISTS search_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id TEXT,
    query TEXT NOT NULL,
    language TEXT DEFAULT 'en',
    results_count INTEGER DEFAULT 0,
    filters_json TEXT,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS search_synonyms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    term TEXT NOT NULL,
    synonym TEXT NOT NULL,
    language TEXT DEFAULT 'all',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS search_analytics_daily (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    query TEXT NOT NULL,
    search_count INTEGER DEFAULT 0,
    zero_result_count INTEGER DEFAULT 0,
    click_count INTEGER DEFAULT 0,
    conversion_count INTEGER DEFAULT 0,
    revenue REAL DEFAULT 0,
    metric_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(query, metric_date)
);

CREATE TABLE IF NOT EXISTS recent_searches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id TEXT,
    query TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_search_history_user ON search_history(user_id);
CREATE INDEX IF NOT EXISTS idx_search_history_query ON search_history(query);
CREATE INDEX IF NOT EXISTS idx_search_synonyms_term ON search_synonyms(term);
CREATE INDEX IF NOT EXISTS idx_recent_searches_user ON recent_searches(user_id);
CREATE INDEX IF NOT EXISTS idx_search_analytics_date ON search_analytics_daily(metric_date);

INSERT OR IGNORE INTO search_synonyms (term, synonym, language) VALUES
('phone', 'mobile', 'en'),
('mobile', 'smartphone', 'en'),
('car', 'automobile', 'en'),
('laptop', 'notebook', 'en'),
('هاتف', 'جوال', 'ar'),
('سياره', 'سيارة', 'ar'),
('computer', 'pc', 'en');
