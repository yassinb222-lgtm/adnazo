const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying notification_preferences v2 migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'recreate_notification_preferences_v2.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('notification_preferences table recreated successfully');

    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notification_preferences'").get();
    console.log('Table exists:', !!tableExists);

    if (tableExists) {
        const columns = db.prepare("PRAGMA table_info(notification_preferences)").all();
        console.log('Columns:');
        columns.forEach(col => console.log('  - ' + col.name + ' (' + col.type + ')'));
    }

    console.log('Migration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}