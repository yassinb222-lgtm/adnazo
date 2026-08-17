const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying verification types system migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_verification_types_system.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('Verification types system tables created successfully');

    const tables = ['verification_types', 'verification_documents', 'verification_requests_v2'];
    for (const table of tables) {
        const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
        console.log(table + ' exists:', !!exists);
        if (exists) {
            const cols = db.prepare('PRAGMA table_info(' + table + ')').all();
            console.log('  Columns:', cols.map(c => c.name).join(', '));
        }
    }

    const types = db.prepare("SELECT type_name, display_name FROM verification_types").all();
    console.log('\nVerification types seeded:');
    types.forEach(t => console.log('  - ' + t.type_name + ' (' + t.display_name + ')'));

    console.log('\nMigration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}