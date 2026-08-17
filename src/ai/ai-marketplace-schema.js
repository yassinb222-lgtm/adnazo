/**
 * AI Marketplace Schema (Phase 15.6)
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

function ensureIndex(sql) {
    try { db.exec(sql); } catch (_) {}
}

function ensureSchema() {
    const raw = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_ai_marketplace.sql'),
        'utf8'
    );
    const tableSql = raw.split(/CREATE INDEX IF NOT EXISTS/i)[0];
    try { db.exec(tableSql); } catch (_) {}

    try {
        db.exec(`
            CREATE TABLE IF NOT EXISTS ai_chat_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER, session_name TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        db.exec(`
            CREATE TABLE IF NOT EXISTS ai_chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER, sender TEXT, message TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
    } catch (_) {}

    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ai_assistant_user ON ai_assistant_interactions(user_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ai_listing_scores_ad ON ai_listing_scores(ad_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ai_governance_user ON ai_governance_logs(user_id)');
    ensureIndex('CREATE INDEX IF NOT EXISTS idx_ai_cost_date ON ai_cost_tracking(metric_date)');
}

module.exports = { ensureSchema };
