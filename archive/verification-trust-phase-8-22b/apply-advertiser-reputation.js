const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying advertiser reputation system migration...');

try {
    // Read and execute the reputation system migration
    const reputationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_advertiser_reputation.sql'), 'utf8');
    
    console.log('Adding reputation_score column to advertisers table...');
    console.log('Creating advertiser_reputation table...');
    
    // Check if reputation_score column already exists
    const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
    const hasReputationScore = advertiserColumns.some(col => col.name === 'reputation_score');
    
    if (!hasReputationScore) {
        db.exec('ALTER TABLE advertisers ADD COLUMN reputation_score INTEGER DEFAULT 0');
        console.log('  ✓ Added reputation_score column');
    } else {
        console.log('  ✓ reputation_score column already exists');
    }
    
    // Create reputation table (without the ALTER TABLE statement)
    const reputationSQLClean = reputationSQL.replace(/ALTER TABLE advertisers ADD COLUMN reputation_score INTEGER DEFAULT 0;\n\n/, '');
    db.exec(reputationSQLClean);
    console.log('✓ advertiser_reputation table created successfully');
    
    // Verify the table exists
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='advertiser_reputation'").get();
    console.log(`  ${tableExists ? '✓' : '✗'} advertiser_reputation table`);
    
    // Show table structure
    if (tableExists) {
        console.log('\nadvertiser_reputation table structure:');
        const columns = db.prepare("PRAGMA table_info(advertiser_reputation)").all();
        columns.forEach(col => console.log(`  - ${col.name} (${col.type})`));
    }
    
    console.log('\n✓ Advertiser reputation system setup completed');
    
} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}