-- Enterprise Global Expansion System

-- VAT & Taxes
CREATE TABLE IF NOT EXISTS taxes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_code VARCHAR(10),
    tax_type VARCHAR(50),
    rate REAL DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Regions
CREATE TABLE IF NOT EXISTS regions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255),
    country_code VARCHAR(10),
    code VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Shipping
CREATE TABLE IF NOT EXISTS shipping_zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255),
    country_code VARCHAR(10),
    base_rate REAL DEFAULT 0,
    free_shipping_threshold REAL DEFAULT 0,
    estimated_days INTEGER DEFAULT 5,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Geo Targeting
CREATE TABLE IF NOT EXISTS geo_targets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_code VARCHAR(10),
    region VARCHAR(255),
    city VARCHAR(255),
    target_type VARCHAR(50),
    target_value TEXT,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Cookie Consent
CREATE TABLE IF NOT EXISTS cookie_consents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    consent TEXT,
    ip_address VARCHAR(50),
    consent_date DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- GDPR
CREATE TABLE IF NOT EXISTS gdpr_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    request_type VARCHAR(50),
    status VARCHAR(20) DEFAULT 'pending',
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Terms
CREATE TABLE IF NOT EXISTS terms_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    content TEXT,
    language VARCHAR(10),
    version VARCHAR(20),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Seed Taxes
INSERT OR IGNORE INTO taxes (country_code, tax_type, rate, is_active) VALUES
('MA', 'VAT', 0.20, 1),
('US', 'Sales Tax', 0.08, 1),
('EU', 'VAT', 0.20, 1),
('SA', 'VAT', 0.15, 1),
('AE', 'VAT', 0.05, 1),
('GB', 'VAT', 0.20, 1);

-- Seed Regions
INSERT OR IGNORE INTO regions (name, country_code, code) VALUES
('North Africa', 'MA', 'NA'),
('Western Europe', 'EU', 'WE'),
('Gulf Region', 'GULF', 'GR'),
('North America', 'US', 'NA'),
('Middle East', 'ME', 'ME');