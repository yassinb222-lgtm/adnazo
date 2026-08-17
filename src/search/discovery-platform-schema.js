/**
 * Discovery Platform Schema (Phase 15.3)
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

function ensureSchema() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_discovery_platform.sql'),
        'utf8'
    );
    db.exec(sql);

    for (const [table, col, def] of [
        ['ads', 'latitude', 'REAL'],
        ['ads', 'longitude', 'REAL'],
        ['ads', 'price', 'REAL'],
        ['ads', 'region', 'TEXT'],
        ['stores', 'latitude', 'REAL'],
        ['stores', 'longitude', 'REAL'],
        ['stores', 'city', 'TEXT'],
        ['stores', 'country', 'TEXT'],
        ['stores', 'region', 'TEXT']
    ]) {
        try { addColumnIfMissing(table, col, def); } catch (_) {}
    }
}

module.exports = { ensureSchema, addColumnIfMissing };
