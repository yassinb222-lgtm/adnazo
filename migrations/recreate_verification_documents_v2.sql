-- Migration: recreate_verification_documents_v2
-- Recreates the verification_documents table with the new schema

DROP TABLE IF EXISTS verification_documents;

CREATE TABLE verification_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER,
    document_type VARCHAR(50),
    file_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_verification_documents_request_id ON verification_documents(request_id);
CREATE INDEX IF NOT EXISTS idx_verification_documents_type ON verification_documents(document_type);