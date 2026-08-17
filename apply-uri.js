const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying unique review index migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_unique_review_index.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('Unique index created successfully');

    const indexExists = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_unique_review'").get();
    console.log('Index exists:', !!indexExists);

    console.log('Migration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}