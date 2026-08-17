-- Migration: recreate_chat_conversations_v2
-- Recreates the chat_conversations table with the new schema

DROP TABLE IF EXISTS chat_conversations;

CREATE TABLE chat_conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type VARCHAR(30),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_type ON chat_conversations(type);