const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying verification system migration...');

try {
    // Drop existing verification tables if they exist
    console.log('Dropping existing verification tables...');
    db.exec('DROP TABLE IF EXISTS company_documents');
    db.exec('DROP TABLE IF EXISTS verification_requests');
    console.log('✓ Existing tables dropped');
    
    // Read and execute the verification system migration
    const verificationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'create_verification_system.sql'), 'utf8');
    
    console.log('Adding verified_badge column to advertisers table...');
    console.log('Creating verification_requests table...');
    
    // Check if verified column already exists
    const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
    const hasVerified = advertiserColumns.some(col => col.name === 'verified');
    
    if (!hasVerified) {
        db.exec('ALTER TABLE advertisers ADD COLUMN verified INTEGER DEFAULT 0');
        console.log('  ✓ Added verified column');
    } else {
        console.log('  ✓ verified column already exists');
    }
    
    // Create verification_requests table
    db.exec(verificationSQL);
    
    console.log('✓ Verification system migration applied successfully');
    
    // Verify the tables and columns exist
    console.log('\nVerifying database structure...');
    
    // Check if verified column exists in advertisers
    console.log(`  ${hasVerified ? '✓' : '✗'} advertisers.verified column`);
    
    // Check if verification_requests table exists
    const verificationRequestsExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_requests'").get();
    console.log(`  ${verificationRequestsExists ? '✓' : '✗'} verification_requests table`);
    
    // Show table structure
    if (verificationRequestsExists) {
        console.log('\nverification_requests table structure:');
        const columns = db.prepare("PRAGMA table_info(verification_requests)").all();
        columns.forEach(col => console.log(`  - ${col.name} (${col.type})`));
    }
    
    console.log('\n✓ Verification system setup completed');
    
} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}