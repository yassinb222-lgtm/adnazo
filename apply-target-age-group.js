const db = require('./db');

async function applyTargetAgeGroupMigration() {
    console.log('=== Applying Target Age Group Migration ===\n');
    
    try {
        // Check if column exists first (SQLite doesn't support IF NOT EXISTS in ALTER TABLE)
        const tableInfo = await db.query("PRAGMA table_info(ads)");
        const hasTargetAgeGroup = tableInfo.rows.some((col) => col.name === "target_age_group");
        
        if (!hasTargetAgeGroup) {
            // Add target_age_group column
            await db.query(`
                ALTER TABLE ads ADD COLUMN target_age_group VARCHAR(50) DEFAULT '18-24'
            `);
            console.log('✓ Added target_age_group column to ads table');
        } else {
            console.log('✓ target_age_group column already exists');
        }

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_ads_target_age_group ON ads(target_age_group)
        `);
        console.log('✓ Created index on target_age_group');

        // Migrate existing data
        const updateResult = await db.query(`
            UPDATE ads 
            SET target_age_group = COALESCE(age_target, '18-24')
            WHERE target_age_group IS NULL OR target_age_group = '18-24'
        `);
        console.log(`✓ Migrated ${updateResult.rows.length} ads to use target_age_group`);

        // Verify the column exists
        const tableColumns = await db.query("PRAGMA table_info(ads)");
        const columnExists = tableColumns.rows.some((col) => col.name === "target_age_group");
        
        if (columnExists) {
            console.log('\n=== Migration Summary ===');
            console.log('target_age_group column: EXISTS');
            
            // Count ads by target_age_group
            const countResult = await db.query(`
                SELECT target_age_group, COUNT(*) as count 
                FROM ads 
                GROUP BY target_age_group
            `);
            console.log('\nAds by target_age_group:');
            countResult.rows.forEach(row => {
                console.log(`  ${row.target_age_group}: ${row.count} ads`);
            });
            
            console.log('\n✓ Target age group migration applied successfully!');
        } else {
            console.log('\n✗ Warning: target_age_group column not found after migration');
        }
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyTargetAgeGroupMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });