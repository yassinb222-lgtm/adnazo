-- Enterprise AI System
-- Creates tables for AI search, recommendations, matching, trends, fraud detection, spam detection, content moderation, auto categorization, smart tags, SEO, descriptions, analytics, chat, brand intelligence, competitor analysis, customer behavior, demand prediction, and marketplace insights

-- ===== AI Search Logs =====
CREATE TABLE IF NOT EXISTS ai_search_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    query TEXT,
    results_count INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Recommendations =====
CREATE TABLE IF NOT EXISTS ai_recommendations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    score REAL,
    reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Product Matches =====
CREATE TABLE IF NOT EXISTS ai_product_matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    matched_product_id INTEGER,
    match_score REAL DEFAULT 0,
    match_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Ad Matches =====
CREATE TABLE IF NOT EXISTS ai_ad_matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id INTEGER,
    matched_ad_id INTEGER,
    match_score REAL DEFAULT 0,
    match_reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Trends =====
CREATE TABLE IF NOT EXISTS ai_trends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword VARCHAR(255),
    score REAL,
    category VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Fraud Cases =====
CREATE TABLE IF NOT EXISTS ai_fraud_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    risk_score REAL,
    reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Fraud Detections =====
CREATE TABLE IF NOT EXISTS ai_fraud_detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    fraud_score REAL DEFAULT 0,
    fraud_type VARCHAR(100),
    details TEXT,
    status VARCHAR(20) DEFAULT 'flagged',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Spam Detections =====
CREATE TABLE IF NOT EXISTS ai_spam_detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_type VARCHAR(50),
    content_id INTEGER,
    spam_score REAL DEFAULT 0,
    spam_type VARCHAR(100),
    details TEXT,
    status VARCHAR(20) DEFAULT 'flagged',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Content Reviews =====
CREATE TABLE IF NOT EXISTS ai_content_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    status VARCHAR(50),
    reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Content Moderation =====
CREATE TABLE IF NOT EXISTS ai_content_moderations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_type VARCHAR(50),
    content_id INTEGER,
    moderation_score REAL DEFAULT 0,
    categories TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Auto Categorizations =====
CREATE TABLE IF NOT EXISTS ai_auto_categorizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    suggested_category VARCHAR(100),
    confidence REAL DEFAULT 0,
    applied INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Smart Tags =====
CREATE TABLE IF NOT EXISTS ai_smart_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    tag VARCHAR(100),
    confidence REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI SEO Generations =====
CREATE TABLE IF NOT EXISTS ai_seo_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    title TEXT,
    meta_description TEXT,
    keywords TEXT,
    slug TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Generated Content =====
CREATE TABLE IF NOT EXISTS ai_generated_content (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    content_type VARCHAR(100),
    source_id INTEGER,
    generated_text TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Description Generations =====
CREATE TABLE IF NOT EXISTS ai_description_generations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type VARCHAR(50),
    entity_id INTEGER,
    description TEXT,
    tone VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Analytics =====
CREATE TABLE IF NOT EXISTS ai_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    metric_type VARCHAR(100),
    metric_value TEXT,
    period VARCHAR(20),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Chat Sessions =====
CREATE TABLE IF NOT EXISTS ai_chat_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_name VARCHAR(255),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Chat Messages =====
CREATE TABLE IF NOT EXISTS ai_chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    sender VARCHAR(50),
    message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Brand Intelligence =====
CREATE TABLE IF NOT EXISTS ai_brand_intelligence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INTEGER,
    brand_name VARCHAR(255),
    metrics TEXT,
    insights TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Competitor Analysis =====
CREATE TABLE IF NOT EXISTS ai_competitor_analysis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INTEGER,
    competitor_id INTEGER,
    analysis_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Customer Behavior =====
CREATE TABLE IF NOT EXISTS ai_customer_behavior (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    behavior_type VARCHAR(100),
    behavior_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Demand Predictions =====
CREATE TABLE IF NOT EXISTS ai_demand_predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER,
    predicted_demand REAL DEFAULT 0,
    confidence REAL DEFAULT 0,
    period VARCHAR(20),
    data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== AI Marketplace Insights =====
CREATE TABLE IF NOT EXISTS ai_marketplace_insights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    insight_type VARCHAR(100),
    insight_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);