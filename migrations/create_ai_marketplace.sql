-- Migration: create_ai_marketplace (Phase 15.6)
-- AI assistant interactions, listing scores, governance, cost tracking

CREATE TABLE IF NOT EXISTS ai_assistant_interactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id INTEGER,
    intent TEXT,
    message TEXT,
    response TEXT,
    locale TEXT DEFAULT 'en',
    success INTEGER DEFAULT 1,
    metadata TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_listing_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER NOT NULL,
    owner_id INTEGER,
    quality_score REAL DEFAULT 0,
    title_score REAL DEFAULT 0,
    description_score REAL DEFAULT 0,
    seo_score REAL DEFAULT 0,
    price_score REAL DEFAULT 0,
    suggestions TEXT,
    scored_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(ad_id)
);

CREATE TABLE IF NOT EXISTS ai_governance_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    blocked INTEGER DEFAULT 0,
    reason TEXT,
    cost_units REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_cost_tracking (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    feature TEXT NOT NULL,
    units REAL DEFAULT 1,
    cost_estimate REAL DEFAULT 0,
    metric_date DATE NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_user_preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    budget_max REAL,
    preferred_categories TEXT,
    preferred_cities TEXT,
    alert_keywords TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_user ON ai_assistant_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_listing_scores_ad ON ai_listing_scores(ad_id);
CREATE INDEX IF NOT EXISTS idx_ai_governance_user ON ai_governance_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_cost_date ON ai_cost_tracking(metric_date);
