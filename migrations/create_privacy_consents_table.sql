-- Create privacy_consents table with requested schema

DROP TABLE IF EXISTS privacy_consents;
CREATE TABLE privacy_consents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    cookie_consent INTEGER DEFAULT 0,
    marketing_consent INTEGER DEFAULT 0,
    analytics_consent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);