/**
 * Trust Ecosystem Schema (Phase 15.0)
 * Idempotent schema ensure for all trust ecosystem tables.
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

const REVIEW_ADDITIVE_COLUMNS = [
    ['review_type', "TEXT DEFAULT 'seller'"],
    ['target_user_id', 'INTEGER'],
    ['reviewer_role', "TEXT DEFAULT 'buyer'"],
    ['moderation_flag', 'TEXT'],
    ['deleted_at', 'DATETIME']
];

function columnExists(table, column) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    return cols.some((c) => c.name === column);
}

function ensureReviewColumns() {
    try {
        db.prepare('SELECT 1 FROM reviews LIMIT 1').get();
    } catch (_) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                advertiser_id INTEGER,
                user_id INTEGER NOT NULL,
                target_user_id INTEGER,
                review_type TEXT DEFAULT 'seller',
                reviewer_role TEXT DEFAULT 'buyer',
                rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
                review_text TEXT,
                status TEXT DEFAULT 'approved',
                moderation_flag TEXT,
                is_hidden INTEGER DEFAULT 0,
                deleted_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
        return;
    }
    for (const [col, def] of REVIEW_ADDITIVE_COLUMNS) {
        if (!columnExists('reviews', col)) {
            try { db.exec(`ALTER TABLE reviews ADD COLUMN ${col} ${def}`); } catch (_) {}
        }
    }
}

function ensureSchema() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_trust_ecosystem.sql'),
        'utf8'
    );
    db.exec(sql);
    ensureReviewColumns();
}

module.exports = { ensureSchema, columnExists };
