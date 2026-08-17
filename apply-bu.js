const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying blocked_users migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_blocked_users.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('blocked_users table created successfully');

    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='blocked_users'").get();
    console.log('Table exists:', !!tableExists);

    if (tableExists) {
        const columns = db.prepare("PRAGMA table_info(blocked_users)").all();
        console.log('Columns:');
        columns.forEach(col => console.log('  - ' + col.name + ' (' + col.type + ')'));
    }

    console.log('Migration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}