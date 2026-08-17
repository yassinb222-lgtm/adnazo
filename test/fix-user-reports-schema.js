/**
 * Fix pre-existing user_reports table schema inconsistency.
 *
 * Background: The `user_reports` table was created by an older migration
 * (migrations/create_user_reports.sql) with columns (id, reporter_id,
 * reported_user_id, reason, status, created_at). The runtime module
 * marketplace-moderation.js expects columns (user_id, ad_id, report_type,
 * details, admin_note) and creates an index on `ad_id`. Because the table
 * already exists without those columns, the CREATE INDEX fails with
 * "no such column: ad_id", which crashes the server on startup.
 *
 * This is a PRE-EXISTING schema issue unrelated to the JWT change. This
 * script adds the missing columns idempotently so the runtime module can
 * start. It does NOT delete data or touch server.js.
 */
const { db } = require('../db');

function columnExists(table, column) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    return cols.some(c => c.name === column);
}

function addColumnIfMissing(table, column, definition) {
    if (!columnExists(table, column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        console.log(`  + Added column ${table}.${column}`);
    } else {
        console.log(`  = Column ${table}.${column} already exists`);
    }
}

console.log('Fixing user_reports table schema...');
console.log('Current columns:', db.prepare('PRAGMA table_info(user_reports)').all().map(c => c.name).join(', '));

// Columns required by marketplace-moderation.js
addColumnIfMissing('user_reports', 'user_id', 'INTEGER');
addColumnIfMissing('user_reports', 'ad_id', 'INTEGER');
addColumnIfMissing('user_reports', 'report_type', 'TEXT');
addColumnIfMissing('user_reports', 'details', 'TEXT');
addColumnIfMissing('user_reports', 'admin_note', 'TEXT');
addColumnIfMissing('user_reports', 'updated_at', 'DATETIME DEFAULT CURRENT_TIMESTAMP');

// Recreate the indexes expected by marketplace-moderation.js
try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_user_reports_status ON user_reports(status)`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_user_reports_ad ON user_reports(ad_id)`);
    console.log('  + Indexes on user_reports created');
} catch (err) {
    console.error('  ! Index error:', err.message);
}

console.log('Final columns:', db.prepare('PRAGMA table_info(user_reports)').all().map(c => c.name).join(', '));
console.log('Done.');