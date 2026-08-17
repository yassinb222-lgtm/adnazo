const db = require('./db');

async function applyFeaturedMigration() {
    console.log('=== Adding featured Column to Ads Table ===\n');
    
    try {
        // Check if column exists first
        const tableInfo = await db.query("PRAGMA table_info(ads)");
        const hasFeatured = tableInfo.rows.some((col) => col.name === "featured");
        
        if (!hasFeatured) {
            await db.query('ALTER TABLE ads ADD COLUMN featured INTEGER DEFAULT 0');
            console.log('✓ Added featured column to ads table');
        } else {
            console.log('✓ featured column already exists');
        }
        
        // Create index
        await db.query('CREATE INDEX IF NOT EXISTS idx_ads_featured ON ads(featured)');
        console.log('✓ Created index on featured');
        
        // Verify
        const verify = await db.query("PRAGMA table_info(ads)");
        const col = verify.rows.find(c => c.name === "featured");
        console.log('\nfeatured column: EXISTS');
        console.log(`Type: ${col.type}`);
        console.log(`Default: ${col.dflt_value}`);
        
        console.log('\n✓ Featured column migration applied successfully!');
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyFeaturedMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });