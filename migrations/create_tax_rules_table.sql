-- Create tax_rules table with requested schema

DROP TABLE IF EXISTS tax_rules;
CREATE TABLE tax_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_id INTEGER,
    tax_name VARCHAR(100),
    tax_rate REAL,
    active INTEGER DEFAULT 1
);

INSERT OR IGNORE INTO tax_rules (country_id, tax_name, tax_rate, active) VALUES
(1, 'VAT', 0.20, 1),
(2, 'Sales Tax', 0.08, 1),
(3, 'VAT', 0.20, 1),
(4, 'VAT', 0.21, 1),
(5, 'VAT', 0.20, 1),
(6, 'VAT', 0.15, 1),
(7, 'VAT', 0.05, 1);