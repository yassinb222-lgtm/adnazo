const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying ad sources system migration...');

try {
    // Drop existing tables if they exist
    console.log('Dropping existing tables...');
    db.exec('DROP TABLE IF EXISTS imported_ads');
    db.exec('DROP TABLE IF EXISTS ad_sources');
    console.log('✓ Existing tables dropped');
    
    // Read and execute the ad_sources migration
    const adSourcesSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_ad_sources_table.sql'), 'utf8');
    console.log('Creating ad_sources table...');
    db.exec(adSourcesSQL);
    console.log('✓ ad_sources table created successfully');
    
    // Read and execute the imported_ads migration
    const importedAdsSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_imported_ads_table.sql'), 'utf8');
    console.log('Creating imported_ads table...');
    db.exec(importedAdsSQL);
    console.log('✓ imported_ads table created successfully');
    
    // Verify the tables exist
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND (name='ad_sources' OR name='imported_ads')").all();
    const tableNames = tables.map(t => t.name);
    
    console.log('\nCreated tables:');
    tableNames.forEach(table => console.log('  -', table));
    
    if (tableNames.includes('ad_sources') && tableNames.includes('imported_ads')) {
        console.log('\n✓ All tables created successfully');
    } else {
        console.log('\n⚠ Some tables are missing');
    }
    
    // Show ad_sources table structure
    console.log('\nad_sources table structure:');
    const adSourcesColumns = db.prepare("PRAGMA table_info(ad_sources)").all();
    adSourcesColumns.forEach(col => console.log(`  - ${col.name} (${col.type})`));
    
    // Show imported_ads table structure
    console.log('\nimported_ads table structure:');
    const importedAdsColumns = db.prepare("PRAGMA table_info(imported_ads)").all();
    importedAdsColumns.forEach(col => console.log(`  - ${col.name} (${col.type})`));
    
} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}