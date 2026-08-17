const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying advertiser analytics migration...');

try {
    // Read and execute the analytics migration
    const analyticsSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_advertiser_analytics.sql'), 'utf8');
    
    console.log('Creating advertiser_analytics table...');
    db.exec('DROP TABLE IF EXISTS advertiser_analytics');
    db.exec(analyticsSQL);
    console.log('✓ advertiser_analytics table created successfully');
    
    // Verify the table exists
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='advertiser_analytics'").get();
    console.log(`  ${tableExists ? '✓' : '✗'} advertiser_analytics table`);
    
    // Show table structure
    if (tableExists) {
        console.log('\nadvertiser_analytics table structure:');
        const columns = db.prepare("PRAGMA table_info(advertiser_analytics)").all();
        columns.forEach(col => console.log(`  - ${col.name} (${col.type})`));
    }
    
    console.log('\n✓ Advertiser analytics system setup completed');
    
} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}