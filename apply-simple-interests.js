const db = require('./db');

async function applySimpleInterestsMigration() {
    console.log('=== Applying Simple Interests Table Migration ===\n');
    
    try {
        // Create interests table
        await db.query(`
            CREATE TABLE IF NOT EXISTS interests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(100) NOT NULL
            )
        `);
        console.log('✓ Created interests table');

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_interests_name ON interests(name)
        `);
        console.log('✓ Created index on interests(name)');

        // Verify the table exists
        const tables = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='interests'");
        const tableExists = tables.rows.length > 0;
        
        if (tableExists) {
            console.log('\n=== Migration Summary ===');
            console.log('interests table: EXISTS');
            
            // Show table structure
            const tableInfo = await db.query("PRAGMA table_info(interests)");
            console.log('\nTable structure:');
            tableInfo.rows.forEach(col => {
                console.log(`  ${col.name} ${col.type} ${col.notnull ? 'NOT NULL' : ''} ${col.pk ? 'PRIMARY KEY' : ''}`);
            });
            
            // Count existing records
            const countResult = await db.query("SELECT COUNT(*) as count FROM interests");
            console.log(`\nExisting records: ${countResult.rows[0].count}`);
            
            console.log('\n✓ Simple interests table migration applied successfully!');
        } else {
            console.log('\n✗ Warning: interests table not found after migration');
        }
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applySimpleInterestsMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });