-- Migration: add_language_to_users
-- Adds language column to users table for user language preference

-- Add language column if it doesn't exist
-- SQLite doesn't support IF NOT EXISTS in ALTER TABLE, so this is handled in the apply script
ALTER TABLE users ADD COLUMN language VARCHAR(10) DEFAULT 'ar';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_users_language ON users(language);
