-- Create languages table with requested schema

DROP TABLE IF EXISTS languages;
CREATE TABLE languages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code VARCHAR(10) UNIQUE,
    name VARCHAR(100),
    is_active INTEGER DEFAULT 1
);

INSERT OR IGNORE INTO languages (code, name, is_active) VALUES
('ar', 'Arabic', 1),
('en', 'English', 1),
('fr', 'French', 1),
('es', 'Spanish', 1);