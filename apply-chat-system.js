/**
 * Apply Chat System Migration (Phase 14.7)
 * Idempotent execution of create_chat_system.sql
 */
const { db } = require('./db');
const fs = require('fs');
const path = require('path');

const ADDITIVE_COLUMNS = [
    { table: 'conversations', column: 'title', type: 'TEXT' },
    { table: 'conversations', column: 'conversation_type', type: "VARCHAR(20) DEFAULT 'private'" },
    { table: 'conversations', column: 'ad_id', type: 'INTEGER' },
    { table: 'conversations', column: 'updated_at', type: 'DATETIME DEFAULT CURRENT_TIMESTAMP' },
    { table: 'conversations', column: 'deleted_at', type: 'DATETIME' },
    { table: 'messages', column: 'message_type', type: "VARCHAR(20) DEFAULT 'text'" },
    { table: 'messages', column: 'delivery_status', type: "VARCHAR(20) DEFAULT 'sent'" },
    { table: 'messages', column: 'edited_at', type: 'DATETIME' },
    { table: 'messages', column: 'deleted_at', type: 'DATETIME' },
    { table: 'messages', column: 'updated_at', type: 'DATETIME DEFAULT CURRENT_TIMESTAMP' },
    { table: 'message_attachments', column: 'storage_key', type: 'TEXT' },
    { table: 'message_attachments', column: 'scan_status', type: "VARCHAR(20) DEFAULT 'pending'" },
    { table: 'message_attachments', column: 'deleted_at', type: 'DATETIME' },
    { table: 'messages', column: 'ai_context', type: 'TEXT' },
    { table: 'conversations', column: 'ai_context', type: 'TEXT' }
];

function columnExists(table, column) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    return cols.some((c) => c.name === column);
}

function addMissingColumns() {
    for (const { table, column, type } of ADDITIVE_COLUMNS) {
        try {
            if (!columnExists(table, column)) {
                db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
            }
        } catch (_) {}
    }
}

function applyChatSystem() {
    console.log('Applying Chat System migration (Phase 14.7)...');
    const sql = fs.readFileSync(
        path.join(__dirname, 'migrations', 'create_chat_system.sql'),
        'utf8'
    );
    try {
        db.exec(sql);
        addMissingColumns();
        console.log('Chat System tables created successfully.');
    } catch (err) {
        console.error('Failed to apply Chat System migration:', err.message);
        process.exit(1);
    }
}

applyChatSystem();
process.exit(0);
