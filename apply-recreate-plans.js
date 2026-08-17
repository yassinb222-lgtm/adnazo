const db = require('./db');

async function applyRecreateSubscriptionPlans() {
    console.log('=== Recreating Subscription Plans Table ===\n');
    
    try {
        // Drop existing table
        await db.query('DROP TABLE IF EXISTS subscription_plans');
        console.log('✓ Dropped existing subscription_plans table');
        
        // Create new table with exact schema
        await db.query(`
            CREATE TABLE subscription_plans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(100),
                price DECIMAL(10,2),
                max_ads INTEGER,
                max_products INTEGER,
                max_brands INTEGER,
                featured_ads_limit INTEGER,
                analytics_access INTEGER DEFAULT 0,
                verification_access INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created subscription_plans table with new schema');
        
        // Seed the plans
        const plans = [
            ['Free', 0, 3, 3, 1, 0, 0, 0],
            ['Starter', 99, 20, 20, 3, 2, 1, 0],
            ['Professional', 299, 100, 100, 10, 10, 1, 1],
            ['Enterprise', 999, 1000, 1000, 50, 100, 1, 1]
        ];
        
        for (const plan of plans) {
            await db.query(
                `INSERT INTO subscription_plans (name, price, max_ads, max_products, max_brands, featured_ads_limit, analytics_access, verification_access)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                plan
            );
            console.log(`✓ Inserted ${plan[0]} plan`);
        }
        
        // Verify the table
        console.log('\n=== Migration Summary ===');
        const result = await db.query('SELECT * FROM subscription_plans ORDER BY id ASC');
        console.log('\nSubscription Plans:');
        result.rows.forEach(plan => {
            console.log(`  ${plan.name}: ${plan.price} MAD | Ads: ${plan.max_ads} | Products: ${plan.max_products} | Brands: ${plan.max_brands} | Featured: ${plan.featured_ads_limit} | Analytics: ${plan.analytics_access} | Verification: ${plan.verification_access}`);
        });
        
        // Show table structure
        const tableInfo = await db.query("PRAGMA table_info(subscription_plans)");
        console.log('\nTable structure:');
        tableInfo.rows.forEach(col => {
            console.log(`  ${col.name} ${col.type} ${col.notnull ? 'NOT NULL' : ''} ${col.pk ? 'PRIMARY KEY' : ''} ${col.dflt_value ? 'DEFAULT ' + col.dflt_value : ''}`);
        });
        
        console.log('\n✓ Subscription plans table recreated successfully!');
        
    } catch (err) {
        console.error('Error recreating subscription_plans:', err.message);
        throw err;
    }
}

applyRecreateSubscriptionPlans()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });