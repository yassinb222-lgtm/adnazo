-- Create countries table with requested schema

DROP TABLE IF EXISTS countries;
CREATE TABLE countries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(150),
    iso_code VARCHAR(10),
    currency_code VARCHAR(10),
    language_code VARCHAR(10),
    active INTEGER DEFAULT 1
);

INSERT OR IGNORE INTO countries (name, iso_code, currency_code, language_code, active) VALUES
('Morocco', 'MA', 'MAD', 'ar', 1),
('United States', 'US', 'USD', 'en', 1),
('France', 'FR', 'EUR', 'fr', 1),
('Spain', 'ES', 'EUR', 'es', 1),
('United Kingdom', 'GB', 'GBP', 'en', 1),
('Saudi Arabia', 'SA', 'SAR', 'ar', 1),
('United Arab Emirates', 'AE', 'AED', 'ar', 1);