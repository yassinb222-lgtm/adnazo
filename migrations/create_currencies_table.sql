-- Create currencies table with requested schema

DROP TABLE IF EXISTS currencies;
CREATE TABLE currencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code VARCHAR(10) UNIQUE,
    name VARCHAR(100),
    symbol VARCHAR(20),
    exchange_rate REAL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO currencies (code, name, symbol, exchange_rate) VALUES
('MAD', 'Moroccan Dirham', 'د.م.', 1.0),
('USD', 'US Dollar', '$', 0.10),
('EUR', 'Euro', '€', 0.092),
('GBP', 'British Pound', '£', 0.079),
('SAR', 'Saudi Riyal', '﷼', 0.375),
('AED', 'UAE Dirham', 'د.إ', 0.367);