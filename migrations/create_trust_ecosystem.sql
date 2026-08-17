-- Migration: create_trust_ecosystem (Phase 15.0)
-- Additive trust, reputation, verification, fraud, dispute foundation

CREATE TABLE IF NOT EXISTS user_reputation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    seller_score REAL DEFAULT 50.0,
    buyer_score REAL DEFAULT 50.0,
    trust_score REAL DEFAULT 50.0,
    trust_level TEXT DEFAULT 'New',
    positive_events INTEGER DEFAULT 0,
    negative_events INTEGER DEFAULT 0,
    fraud_penalties INTEGER DEFAULT 0,
    review_count INTEGER DEFAULT 0,
    avg_rating REAL DEFAULT 0,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reputation_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    delta REAL NOT NULL DEFAULT 0,
    seller_delta REAL DEFAULT 0,
    buyer_delta REAL DEFAULT 0,
    reason TEXT,
    source_type TEXT,
    source_id INTEGER,
    metadata TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS review_replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    reply_text TEXT NOT NULL,
    is_hidden INTEGER DEFAULT 0,
    moderation_flag TEXT,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (review_id) REFERENCES reviews(id)
);

CREATE TABLE IF NOT EXISTS trust_verification_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    verification_type TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    badge_type TEXT,
    document_ref TEXT,
    admin_notes TEXT,
    rejection_reason TEXT,
    reviewed_by INTEGER,
    reviewed_at DATETIME,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trust_verification_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    verification_type TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_id INTEGER,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispute_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opener_id INTEGER NOT NULL,
    respondent_id INTEGER NOT NULL,
    order_id INTEGER,
    listing_id INTEGER,
    category TEXT DEFAULT 'general',
    status TEXT DEFAULT 'open',
    priority TEXT DEFAULT 'normal',
    description TEXT,
    resolution TEXT,
    resolved_by INTEGER,
    escalated_at DATETIME,
    resolved_at DATETIME,
    escrow_locked INTEGER DEFAULT 0,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispute_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dispute_id INTEGER NOT NULL,
    uploaded_by INTEGER NOT NULL,
    evidence_type TEXT DEFAULT 'document',
    file_url TEXT,
    description TEXT,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dispute_id) REFERENCES dispute_cases(id)
);

CREATE TABLE IF NOT EXISTS trust_fraud_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    listing_id INTEGER,
    flag_type TEXT NOT NULL,
    risk_level TEXT DEFAULT 'Low',
    reason TEXT,
    metadata TEXT,
    is_resolved INTEGER DEFAULT 0,
    resolved_at DATETIME,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trust_escrow_holds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    payer_id INTEGER NOT NULL,
    payee_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'MAD',
    status TEXT DEFAULT 'held',
    dispute_id INTEGER,
    released_at DATETIME,
    refunded_at DATETIME,
    deleted_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_reputation_user_id ON user_reputation(user_id);
CREATE INDEX IF NOT EXISTS idx_user_reputation_trust_level ON user_reputation(trust_level);
CREATE INDEX IF NOT EXISTS idx_reputation_history_user_id ON reputation_history(user_id);
CREATE INDEX IF NOT EXISTS idx_reputation_history_created_at ON reputation_history(created_at);
CREATE INDEX IF NOT EXISTS idx_review_replies_review_id ON review_replies(review_id);
CREATE INDEX IF NOT EXISTS idx_trust_verification_user_id ON trust_verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_trust_verification_status ON trust_verification_requests(status);
CREATE INDEX IF NOT EXISTS idx_dispute_cases_opener ON dispute_cases(opener_id);
CREATE INDEX IF NOT EXISTS idx_dispute_cases_respondent ON dispute_cases(respondent_id);
CREATE INDEX IF NOT EXISTS idx_dispute_cases_status ON dispute_cases(status);
CREATE INDEX IF NOT EXISTS idx_dispute_evidence_dispute_id ON dispute_evidence(dispute_id);
CREATE INDEX IF NOT EXISTS idx_trust_fraud_flags_user_id ON trust_fraud_flags(user_id);
CREATE INDEX IF NOT EXISTS idx_trust_fraud_flags_risk_level ON trust_fraud_flags(risk_level);
CREATE INDEX IF NOT EXISTS idx_trust_escrow_holds_status ON trust_escrow_holds(status);
