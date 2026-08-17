const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying search indexes migration...');

try {
    // Read and execute the search indexes migration
    const indexesSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_search_indexes.sql'), 'utf8');
    
    console.log('Creating search indexes...');
    db.exec(indexesSQL);
    console.log('✓ Search indexes created successfully');
    
    // Verify indexes were created
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'").all();
    console.log(`\nTotal indexes created: ${indexes.length}`);
    console.log('Indexes:');
    indexes.forEach(idx => console.log(`  - ${idx.name}`));
    
    console.log('\n✓ Search optimization completed');
    
} catch (error) {
    console.error('Error applying search indexes:', error);
} finally {
    db.close();
}