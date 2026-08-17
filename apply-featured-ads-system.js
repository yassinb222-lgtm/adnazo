const db = require('./db');

async function applyFeaturedAdsSystem() {
    console.log('=== Creating Featured Ads System ===\n');
    
    try {
        // Create featured_promotions table
        await db.query(`
            CREATE TABLE IF NOT EXISTS featured_promotions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ad_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                promotion_type VARCHAR(50) NOT NULL,
                duration_days INTEGER NOT NULL,
                start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
                end_date DATETIME NOT NULL,
                status VARCHAR(30) DEFAULT 'pending',
                admin_notes TEXT,
                reviewed_by INTEGER,
                reviewed_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(ad_id) REFERENCES ads(id) ON DELETE CASCADE,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY(reviewed_by) REFERENCES users(id)
            )
        `);
        console.log('✓ Created featured_promotions table');

        // Create featured_analytics table
        await db.query(`
            CREATE TABLE IF NOT EXISTS featured_analytics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                promotion_id INTEGER NOT NULL,
                ad_id INTEGER NOT NULL,
                views INTEGER DEFAULT 0,
                clicks INTEGER DEFAULT 0,
                favorites INTEGER DEFAULT 0,
                shares INTEGER DEFAULT 0,
                date DATE DEFAULT CURRENT_DATE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(promotion_id) REFERENCES featured_promotions(id) ON DELETE CASCADE,
                FOREIGN KEY(ad_id) REFERENCES ads(id) ON DELETE CASCADE,
                UNIQUE(promotion_id, date)
            )
        `);
        console.log('✓ Created featured_analytics table');

        // Create featured_pricing table
        await db.query(`
            CREATE TABLE IF NOT EXISTS featured_pricing (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                promotion_type VARCHAR(50) NOT NULL,
                duration_days INTEGER NOT NULL,
                price DECIMAL(10,2) NOT NULL,
                currency VARCHAR(10) DEFAULT 'MAD',
                is_active BOOLEAN DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(promotion_type, duration_days)
            )
        `);
        console.log('✓ Created featured_pricing table');

        // Seed pricing data
        await db.query(`
            INSERT OR IGNORE INTO featured_pricing (promotion_type, duration_days, price) VALUES
            ('sponsored', 1, 50.00),
            ('sponsored', 7, 300.00),
            ('sponsored', 30, 1200.00),
            ('premium', 1, 100.00),
            ('premium', 7, 600.00),
            ('premium', 30, 2400.00),
            ('homepage', 1, 150.00),
            ('homepage', 7, 900.00),
            ('homepage', 30, 3600.00)
        `);
        console.log('✓ Seeded pricing data');

        // Create indexes
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_promotions_ad_id ON featured_promotions(ad_id)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_promotions_user_id ON featured_promotions(user_id)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_promotions_status ON featured_promotions(status)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_promotions_end_date ON featured_promotions(end_date)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_promotions_type ON featured_promotions(promotion_type)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_analytics_promotion_id ON featured_analytics(promotion_id)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_analytics_ad_id ON featured_analytics(ad_id)');
        await db.query('CREATE INDEX IF NOT EXISTS idx_featured_analytics_date ON featured_analytics(date)');
        console.log('✓ Created all indexes');

        // Verify tables
        const tables = await db.query(`
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name IN ('featured_promotions', 'featured_analytics', 'featured_pricing')
        `);
        
        console.log('\n✓ Tables created:');
        tables.rows.forEach(table => console.log(`  - ${table.name}`));

        console.log('\n✓ Featured Ads System migration applied successfully!');
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyFeaturedAdsSystem()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });