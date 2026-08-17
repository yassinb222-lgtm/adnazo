const db = require('./db');

async function applyTargetLanguageMigration() {
    console.log('=== Applying Target Language Migration ===\n');
    
    try {
        // Check if column exists first (SQLite doesn't support IF NOT EXISTS in ALTER TABLE)
        const tableInfo = await db.query("PRAGMA table_info(ads)");
        const hasTargetLanguage = tableInfo.rows.some((col) => col.name === "target_language");
        
        if (!hasTargetLanguage) {
            // Add target_language column
            await db.query(`
                ALTER TABLE ads ADD COLUMN target_language VARCHAR(50) DEFAULT 'Arabic'
            `);
            console.log('✓ Added target_language column to ads table');
        } else {
            console.log('✓ target_language column already exists');
        }

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ads_target_language ON ads(target_language)
        `);
        console.log('✓ Created index on target_language');

        // Migrate existing data
        const updateResult = await db.query(`
            UPDATE ads 
            SET target_language = COALESCE(language, 'Arabic')
            WHERE target_language IS NULL OR target_language = 'Arabic'
        `);
        console.log(`✓ Migrated ${updateResult.rows.length} ads to use target_language`);

        // Verify the column exists
        const tableColumns = await db.query("PRAGMA table_info(ads)");
        const columnExists = tableColumns.rows.some((col) => col.name === "target_language");
        
        if (columnExists) {
            console.log('\n=== Migration Summary ===');
            console.log('target_language column: EXISTS');
            
            // Count ads by target_language
            const countResult = await db.query(`
                SELECT target_language, COUNT(*) as count 
                FROM ads 
                GROUP BY target_language
            `);
            console.log('\nAds by target_language:');
            countResult.rows.forEach(row => {
                console.log(`  ${row.target_language}: ${row.count} ads`);
            });
            
            console.log('\n✓ Target language migration applied successfully!');
        } else {
            console.log('\n✗ Warning: target_language column not found after migration');
        }
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyTargetLanguageMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });