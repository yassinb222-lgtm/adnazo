-- Migration: create_verification_types_system
-- Creates tables for the enhanced Verification & Trust System

CREATE TABLE IF NOT EXISTS verification_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type_name VARCHAR(50) UNIQUE NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS verification_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    verification_request_id INTEGER,
    user_id INTEGER,
    document_type VARCHAR(50) NOT NULL,
    document_url TEXT NOT NULL,
    status VARCHAR(30) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS verification_requests_v2 (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    verification_type VARCHAR(50) NOT NULL,
    status VARCHAR(30) DEFAULT 'pending',
    notes TEXT,
    admin_notes TEXT,
    reviewed_by INTEGER,
    reviewed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_types_name ON verification_types(type_name);
CREATE INDEX IF NOT EXISTS idx_verification_documents_request_id ON verification_documents(verification_request_id);
CREATE INDEX IF NOT EXISTS idx_verification_documents_user_id ON verification_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_v2_user_id ON verification_requests_v2(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_v2_status ON verification_requests_v2(status);
CREATE INDEX IF NOT EXISTS idx_verification_requests_v2_type ON verification_requests_v2(verification_type);

-- Seed verification types
INSERT OR IGNORE INTO verification_types (type_name, display_name, description) VALUES
('email', 'Email Verification', 'Verify email address ownership'),
('phone', 'Phone Verification', 'Verify phone number ownership'),
('company', 'Company Verification', 'Verify company registration and legal status'),
('brand', 'Brand Verification', 'Verify brand ownership and trademark'),
('website', 'Website Verification', 'Verify website ownership'),
('identity', 'Identity Verification', 'Verify personal identity with government ID');