-- Migration: create_simple_interests
-- Creates a simple interests table

-- Create interests table
CREATE TABLE IF NOT EXISTS interests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL
);

-- Create index for name lookups
CREATE INDEX IF NOT EXISTS idx_interests_name ON interests(name);