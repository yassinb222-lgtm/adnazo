const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying campaigns system migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_campaigns_system.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('Campaigns system tables created successfully');

    const tables = ['campaigns', 'campaign_analytics'];
    for (const table of tables) {
        const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
        console.log(table + ' exists:', !!exists);
        if (exists) {
            const cols = db.prepare('PRAGMA table_info(' + table + ')').all();
            console.log('  Columns:', cols.map(c => c.name).join(', '));
        }
    }

    console.log('Migration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}