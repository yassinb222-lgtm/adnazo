const db = require('./db');

async function applyTargetGenderMigration() {
    console.log('=== Applying Target Gender Migration ===\n');
    
    try {
        // Check if column exists first (SQLite doesn't support IF NOT EXISTS in ALTER TABLE)
        const tableInfo = await db.query("PRAGMA table_info(ads)");
        const hasTargetGender = tableInfo.rows.some((col) => col.name === "target_gender");
        
        if (!hasTargetGender) {
            // Add target_gender column
            await db.query(`
                ALTER TABLE ads ADD COLUMN target_gender VARCHAR(20) DEFAULT 'All'
            `);
            console.log('✓ Added target_gender column to ads table');
        } else {
            console.log('✓ target_gender column already exists');
        }

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ads_target_gender ON ads(target_gender)
        `);
        console.log('✓ Created index on target_gender');

        // Migrate existing data
        const updateResult = await db.query(`
            UPDATE ads 
            SET target_gender = COALESCE(gender_target, 'All')
            WHERE target_gender IS NULL OR target_gender = 'All'
        `);
        console.log(`✓ Migrated ${updateResult.rows.length} ads to use target_gender`);

        // Verify the column exists
        const tableColumns = await db.query("PRAGMA table_info(ads)");
        const columnExists = tableColumns.rows.some((col) => col.name === "target_gender");
        
        if (columnExists) {
            console.log('\n=== Migration Summary ===');
            console.log('target_gender column: EXISTS');
            
            // Count ads by target_gender
            const countResult = await db.query(`
                SELECT target_gender, COUNT(*) as count 
                FROM ads 
                GROUP BY target_gender
            `);
            console.log('\nAds by target_gender:');
            countResult.rows.forEach(row => {
                console.log(`  ${row.target_gender}: ${row.count} ads`);
            });
            
            console.log('\n✓ Target gender migration applied successfully!');
        } else {
            console.log('\n✗ Warning: target_gender column not found after migration');
        }
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyTargetGenderMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });