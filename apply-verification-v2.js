const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying verification system v2 migration...');

try {
    console.log('Adding new columns to verification_requests table...');
    
    // Add new columns to verification_requests
    const columnsToAdd = [
        'national_id VARCHAR(255)',
        'passport_number VARCHAR(255)',
        'company_certificate VARCHAR(255)',
        'documents JSON',
        'verification_level VARCHAR(30) DEFAULT \'basic\'',
        'admin_notes TEXT',
        'rejection_reason TEXT',
        'requested_documents TEXT',
        'updated_at DATETIME DEFAULT CURRENT_TIMESTAMP',
        'reviewed_at DATETIME',
        'reviewed_by INTEGER'
    ];

    const existingColumns = db.prepare("PRAGMA table_info(verification_requests)").all();
    const existingColumnNames = existingColumns.map(col => col.name);

    columnsToAdd.forEach(columnDef => {
        const columnName = columnDef.split(' ')[0];
        if (!existingColumnNames.includes(columnName)) {
            try {
                db.exec(`ALTER TABLE verification_requests ADD COLUMN ${columnDef}`);
                console.log(`  ✓ Added column: ${columnName}`);
            } catch (err) {
                console.log(`  - Column ${columnName} already exists or error: ${err.message}`);
            }
        } else {
            console.log(`  - Column ${columnName} already exists`);
        }
    });

    // Create verification_notifications table
    console.log('\nCreating verification_notifications table...');
    db.exec(`
        CREATE TABLE IF NOT EXISTS verification_notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            request_id INTEGER NOT NULL,
            type VARCHAR(30) NOT NULL,
            title VARCHAR(255) NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(request_id) REFERENCES verification_requests(id)
        )
    `);
    console.log('  ✓ verification_notifications table created');

    // Create indexes
    console.log('\nCreating indexes...');
    const indexes = [
        'CREATE INDEX IF NOT EXISTS idx_verification_requests_level ON verification_requests(verification_level)',
        'CREATE INDEX IF NOT EXISTS idx_verification_notifications_user ON verification_notifications(user_id)',
        'CREATE INDEX IF NOT EXISTS idx_verification_notifications_read ON verification_notifications(is_read)'
    ];

    indexes.forEach(indexSQL => {
        try {
            db.exec(indexSQL);
            console.log(`  ✓ Created index: ${indexSQL.split('ON ')[1].split(' ')[0]}`);
        } catch (err) {
            console.log(`  - Index creation error: ${err.message}`);
        }
    });

    // Add verification_level and verified_brand to advertisers if they don't exist
    console.log('\nChecking advertisers table...');
    const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
    const advertiserColumnNames = advertiserColumns.map(col => col.name);

    if (!advertiserColumnNames.includes('verification_level')) {
        db.exec("ALTER TABLE advertisers ADD COLUMN verification_level VARCHAR(30) DEFAULT 'none'");
        console.log('  ✓ Added verification_level column to advertisers');
    }
    if (!advertiserColumnNames.includes('verified_brand')) {
        db.exec("ALTER TABLE advertisers ADD COLUMN verified_brand INTEGER DEFAULT 0");
        console.log('  ✓ Added verified_brand column to advertisers');
    }
    if (!advertiserColumnNames.includes('verification_date')) {
        db.exec("ALTER TABLE advertisers ADD COLUMN verification_date DATETIME");
        console.log('  ✓ Added verification_date column to advertisers');
    }

    console.log('\n✓ Verification system v2 migration applied successfully');
    
    // Verify the changes
    console.log('\nVerifying database structure...');
    const verificationRequestsColumns = db.prepare("PRAGMA table_info(verification_requests)").all();
    console.log('\nverification_requests columns:');
    verificationRequestsColumns.forEach(col => console.log(`  - ${col.name} (${col.type})`));

    const notificationsExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_notifications'").get();
    console.log(`\n${notificationsExists ? '✓' : '✗'} verification_notifications table`);

} catch (error) {
    console.error('Error applying migration:', error);
} finally {
    db.close();
}