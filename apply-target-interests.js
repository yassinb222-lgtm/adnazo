const db = require('./db');

async function applyTargetInterestsMigration() {
    console.log('=== Applying Target Interests Migration ===\n');
    
    try {
        // Check if column exists first (SQLite doesn't support IF NOT EXISTS in ALTER TABLE)
        const tableInfo = await db.query("PRAGMA table_info(ads)");
        const hasTargetInterests = tableInfo.rows.some((col) => col.name === "target_interests");
        
        if (!hasTargetInterests) {
            // Add target_interests column
            await db.query(`
                ALTER TABLE ads ADD COLUMN target_interests TEXT
            `);
            console.log('✓ Added target_interests column to ads table');
        } else {
            console.log('✓ target_interests column already exists');
        }

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ads_target_interests ON ads(target_interests)
        `);
        console.log('✓ Created index on target_interests');

        // Verify the column exists
        const tableColumns = await db.query("PRAGMA table_info(ads)");
        const columnExists = tableColumns.rows.some((col) => col.name === "target_interests");
        
        if (columnExists) {
            console.log('\n=== Migration Summary ===');
            console.log('target_interests column: EXISTS');
            console.log('Type: TEXT (for storing JSON array of interest IDs)');
            console.log('\n✓ Target interests migration applied successfully!');
        } else {
            console.log('\n✗ Warning: target_interests column not found after migration');
        }
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyTargetInterestsMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });