/**
 * Global Platform Schema (Phase 15.5)
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

function addColumnIfMissing(table, column, definition) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some(c => c.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

function ensureIndex(sql) {
    try { db.exec(sql); } catch (_) {}
}

function tableExists(name) {
    return !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name);
}

function seedDefaultRegions() {
    if (db.prepare('SELECT COUNT(*) AS c FROM global_regions').get().c > 0) return;
    const regions = [
        ['Africa', 'MA', 'Morocco', null, null, 'Casablanca', 'Africa/Casablanca', 'MA-VAT'],
        ['Africa', 'MA', 'Morocco', null, null, 'Rabat', 'Africa/Casablanca', 'MA-VAT'],
        ['Europe', 'FR', 'France', 'IDF', 'Île-de-France', 'Paris', 'Europe/Paris', 'EU-VAT'],
        ['Europe', 'DE', 'Germany', 'BE', 'Berlin', 'Berlin', 'Europe/Berlin', 'EU-VAT'],
        ['Europe', 'GB', 'United Kingdom', 'ENG', 'England', 'London', 'Europe/London', 'UK-VAT'],
        ['Middle East', 'AE', 'United Arab Emirates', null, null, 'Dubai', 'Asia/Dubai', 'AE-VAT'],
        ['Middle East', 'SA', 'Saudi Arabia', null, null, 'Riyadh', 'Asia/Riyadh', 'SA-VAT'],
        ['North America', 'US', 'United States', 'CA', 'California', 'Los Angeles', 'America/Los_Angeles', 'US-SALES'],
        ['North America', 'US', 'United States', 'NY', 'New York', 'New York', 'America/New_York', 'US-SALES'],
        ['North America', 'CA', 'Canada', 'ON', 'Ontario', 'Toronto', 'America/Toronto', 'CA-GST']
    ];
    const ins = db.prepare(`
        INSERT INTO global_regions (continent, country_code, country_name, state_code, state_name, city_name, timezone, tax_zone)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of regions) ins.run(...r);
}

function seedTaxRules() {
    if (db.prepare('SELECT COUNT(*) AS c FROM tax_zone_rules').get().c > 0) return;
    const rules = [
        ['MA', null, 'vat', 0.20, 0, 'Morocco VAT'],
        ['FR', null, 'vat', 0.20, 1, 'France VAT incl. digital'],
        ['DE', null, 'vat', 0.19, 1, 'Germany VAT'],
        ['GB', null, 'vat', 0.20, 1, 'UK VAT'],
        ['US', 'CA', 'sales_tax', 0.0725, 0, 'California sales tax'],
        ['US', 'NY', 'sales_tax', 0.08, 0, 'New York sales tax'],
        ['CA', 'ON', 'gst', 0.13, 1, 'Ontario HST'],
        ['AE', null, 'vat', 0.05, 1, 'UAE VAT'],
        ['SA', null, 'vat', 0.15, 1, 'Saudi VAT']
    ];
    const ins = db.prepare(`
        INSERT INTO tax_zone_rules (country_code, region_code, tax_type, rate, digital_services, description, effective_from)
        VALUES (?, ?, ?, ?, ?, ?, date('now'))
    `);
    for (const r of rules) ins.run(...r);
}

function seedExchangeRates() {
    const pairs = [
        ['MAD', 'USD', 0.10], ['MAD', 'EUR', 0.092], ['MAD', 'GBP', 0.079],
        ['MAD', 'CAD', 0.135], ['MAD', 'AED', 0.367], ['MAD', 'SAR', 0.375],
        ['USD', 'EUR', 0.92], ['USD', 'GBP', 0.79], ['USD', 'MAD', 10.0],
        ['USD', 'CAD', 1.35], ['USD', 'AED', 3.67], ['USD', 'SAR', 3.75],
        ['EUR', 'USD', 1.09], ['EUR', 'GBP', 0.86], ['EUR', 'MAD', 10.87]
    ];
    const today = new Date().toISOString().slice(0, 10);
    for (const [base, target, rate] of pairs) {
        try {
            db.prepare(`
                INSERT OR IGNORE INTO currency_exchange_rates (base_currency, target_currency, rate, updated_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            `).run(base, target, rate);
        } catch (_) {}
        try {
            db.prepare(`
                INSERT OR IGNORE INTO currency_rate_history (base_currency, target_currency, rate, rate_date)
                VALUES (?, ?, ?, ?)
            `).run(base, target, rate, today);
        } catch (_) {}
    }
}

function ensureSchema() {
    const raw = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_global_platform.sql'),
        'utf8'
    );
    const tableSql = raw.split(/CREATE INDEX IF NOT EXISTS/i)[0];
    try { db.exec(tableSql); } catch (_) {}

    if (tableExists('currency_exchange_rates')) {
        try { addColumnIfMissing('currency_exchange_rates', 'updated_at', 'DATETIME'); } catch (_) {}
    } else {
        db.exec(`
            CREATE TABLE IF NOT EXISTS currency_exchange_rates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                base_currency TEXT NOT NULL,
                target_currency TEXT NOT NULL,
                rate REAL NOT NULL,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(base_currency, target_currency)
            )
        `);
    }

    ensureIndex('CREATE INDEX IF NOT EXISTS idx_translation_strings_locale ON translation_strings(locale)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_currency_rate_history_date ON currency_rate_history(rate_date)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_global_regions_country ON global_regions(country_code)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_tax_zone_rules_country ON tax_zone_rules(country_code)');

    seedDefaultRegions();
    seedTaxRules();
    seedExchangeRates();
}

module.exports = { ensureSchema };
