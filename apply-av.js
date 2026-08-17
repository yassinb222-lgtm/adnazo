const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying advertiser_verifications migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_advertiser_verifications.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('advertiser_verifications table created successfully');

    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='advertiser_verifications'").get();
    console.log('Table exists:', !!tableExists);

    if (tableExists) {
        const columns = db.prepare("PRAGMA table_info(advertiser_verifications)").all();
        console.log('Columns:');
        columns.forEach(col => console.log('  - ' + col.name + ' (' + col.type + ')'));
    }

    console.log('Migration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}