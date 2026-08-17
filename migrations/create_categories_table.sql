-- Migration: create_categories_table
-- Creates the `categories` table referenced by ads.category

CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL
);
