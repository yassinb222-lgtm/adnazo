/**
 * Revenue Platform Schema (Phase 15.4)
 * Extends legacy ad_campaigns table for backward compatibility.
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

function ensureSchema() {
    const sqlPath = path.join(__dirname, '../../migrations/create_revenue_platform.sql');
    const raw = fs.readFileSync(sqlPath, 'utf8');
    const tableSql = raw.split(/CREATE INDEX IF NOT EXISTS/i)[0];
    try { db.exec(tableSql); } catch (_) {}

    if (tableExists('ad_campaigns')) {
        const legacyCols = [
            ['owner_id', 'INTEGER'],
            ['store_id', 'INTEGER'],
            ['ad_id', 'INTEGER'],
            ['name', 'TEXT'],
            ['campaign_type', "TEXT DEFAULT 'sponsored'"],
            ['pricing_model', "TEXT DEFAULT 'cpc'"],
            ['budget_total', 'REAL DEFAULT 0'],
            ['budget_spent', 'REAL DEFAULT 0'],
            ['daily_limit', 'REAL DEFAULT 0'],
            ['daily_spent', 'REAL DEFAULT 0'],
            ['bid_amount', 'REAL DEFAULT 0.50'],
            ['target_categories', 'TEXT'],
            ['target_geo', 'TEXT'],
            ['target_devices', 'TEXT'],
            ['target_audience', 'TEXT'],
            ['starts_at', 'DATETIME'],
            ['ends_at', 'DATETIME'],
            ['impressions', 'INTEGER DEFAULT 0'],
            ['clicks', 'INTEGER DEFAULT 0'],
            ['conversions', 'INTEGER DEFAULT 0'],
            ['revenue', 'REAL DEFAULT 0'],
            ['deleted_at', 'DATETIME'],
            ['updated_at', 'DATETIME']
        ];
        for (const [col, def] of legacyCols) {
            try { addColumnIfMissing('ad_campaigns', col, def); } catch (_) {}
        }
        const cols = db.prepare('PRAGMA table_info(ad_campaigns)').all().map(c => c.name);
        if (cols.includes('advertiser_id') && cols.includes('owner_id')) {
            try {
                db.exec('UPDATE ad_campaigns SET owner_id = advertiser_id WHERE owner_id IS NULL');
            } catch (_) {}
        }
        if (cols.includes('campaign_name') && cols.includes('name')) {
            try {
                db.exec('UPDATE ad_campaigns SET name = campaign_name WHERE name IS NULL');
            } catch (_) {}
        }
        if (cols.includes('budget') && cols.includes('budget_total')) {
            try {
                db.exec('UPDATE ad_campaigns SET budget_total = budget WHERE budget_total IS NULL OR budget_total = 0');
            } catch (_) {}
        }
        if (cols.includes('spent') && cols.includes('budget_spent')) {
            try {
                db.exec('UPDATE ad_campaigns SET budget_spent = spent WHERE budget_spent IS NULL OR budget_spent = 0');
            } catch (_) {}
        }
        if (cols.includes('start_date') && cols.includes('starts_at')) {
            try {
                db.exec('UPDATE ad_campaigns SET starts_at = start_date WHERE starts_at IS NULL');
            } catch (_) {}
        }
        if (cols.includes('end_date') && cols.includes('ends_at')) {
            try {
                db.exec('UPDATE ad_campaigns SET ends_at = end_date WHERE ends_at IS NULL');
            } catch (_) {}
        }
    }

    if (!tableExists('sponsored_placements')) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS sponsored_placements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER NOT NULL,
                placement_type TEXT NOT NULL,
                entity_id INTEGER,
                boost_score REAL DEFAULT 1.0,
                is_active INTEGER DEFAULT 1,
                deleted_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
    }

    if (!tableExists('campaign_performance')) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS campaign_performance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER NOT NULL,
                metric_date DATE NOT NULL,
                impressions INTEGER DEFAULT 0,
                clicks INTEGER DEFAULT 0,
                conversions INTEGER DEFAULT 0,
                spend REAL DEFAULT 0,
                revenue REAL DEFAULT 0,
                ctr REAL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(campaign_id, metric_date)
            )
        `);
    }

    if (!tableExists('seller_promotions')) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS seller_promotions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                store_id INTEGER NOT NULL,
                owner_id INTEGER NOT NULL,
                promotion_type TEXT NOT NULL,
                status TEXT DEFAULT 'active',
                price_paid REAL DEFAULT 0,
                priority_boost REAL DEFAULT 1.0,
                starts_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                expires_at DATETIME,
                deleted_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
    } else {
        for (const [col, def] of [
            ['owner_id', 'INTEGER'], ['status', "TEXT DEFAULT 'active'"],
            ['price_paid', 'REAL DEFAULT 0'], ['priority_boost', 'REAL DEFAULT 1.0'],
            ['starts_at', 'DATETIME'], ['expires_at', 'DATETIME'], ['deleted_at', 'DATETIME']
        ]) {
            try { addColumnIfMissing('seller_promotions', col, def); } catch (_) {}
        }
    }

    if (!tableExists('revenue_metrics_daily')) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS revenue_metrics_daily (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                metric_date DATE NOT NULL UNIQUE,
                subscription_revenue REAL DEFAULT 0,
                advertising_revenue REAL DEFAULT 0,
                featured_revenue REAL DEFAULT 0,
                promotion_revenue REAL DEFAULT 0,
                order_revenue REAL DEFAULT 0,
                total_revenue REAL DEFAULT 0,
                new_customers INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
    }

    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ad_campaigns_owner ON ad_campaigns(owner_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ad_campaigns_status ON ad_campaigns(status)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_sponsored_placements_campaign ON sponsored_placements(campaign_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_seller_promotions_store ON seller_promotions(store_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_campaign_performance_date ON campaign_performance(metric_date)');
}

module.exports = { ensureSchema };
