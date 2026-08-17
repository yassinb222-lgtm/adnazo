-- Enterprise Verification & Trust System
-- Creates tables for verification badges, trust scores, and verification requests

-- ===== Verification Badges =====
CREATE TABLE IF NOT EXISTS verification_badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    badge_type VARCHAR(50) NOT NULL, -- 'official_verification', 'trusted_advertiser', 'official_brand'
    badge_name VARCHAR(100) NOT NULL,
    badge_description TEXT,
    icon_emoji VARCHAR(10),
    color_hex VARCHAR(7),
    is_active BOOLEAN DEFAULT true,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_badges_type ON verification_badges(badge_type);

-- ===== User Badges =====
CREATE TABLE IF NOT EXISTS user_badges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    badge_id INTEGER NOT NULL,
    entity_type VARCHAR(30) NOT NULL, -- 'advertiser', 'brand', 'company'
    entity_id INTEGER,
    awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    UNIQUE(user_id, badge_id, entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_user_badges_user ON user_badges(user_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_entity ON user_badges(entity_type, entity_id);

-- ===== Trust Scores =====
CREATE TABLE IF NOT EXISTS trust_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    score INTEGER DEFAULT 0,
    verified INTEGER DEFAULT 0,
    followers INTEGER DEFAULT 0,
    active_ads INTEGER DEFAULT 0,
    reports_count INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_trust_scores_user ON trust_scores(user_id);
CREATE INDEX IF NOT EXISTS idx_trust_scores_score ON trust_scores(score DESC);

-- ===== Verification Requests =====
CREATE TABLE IF NOT EXISTS verification_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    verification_type VARCHAR(50),
    document_url TEXT,
    status VARCHAR(30) DEFAULT 'pending',
    admin_notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);

-- ===== Verification Documents =====
CREATE TABLE IF NOT EXISTS verification_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    document_type VARCHAR(50) NOT NULL,
    document_url TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_documents_request ON verification_documents(request_id);
CREATE INDEX IF NOT EXISTS idx_verification_documents_user ON verification_documents(user_id);

-- ===== Seed Badges =====
INSERT OR IGNORE INTO verification_badges (badge_type, badge_name, badge_description, icon_emoji, color_hex) VALUES
('official_verification', 'Official Verification', 'Verified official account', '✅', '#10B981'),
('trusted_advertiser', 'Trusted Advertiser', 'Trusted advertiser with high trust score', '🏆', '#F59E0B'),
('official_brand', 'Official Brand', 'Verified official brand', '🏷️', '#3B82F6');
