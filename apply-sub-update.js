const db = require('./db');

async function applySubUpdate() {
    console.log('=== Applying Subscription Plans Update Migration ===\n');
    
    try {
        // Check existing columns in subscription_plans
        const plansInfo = await db.query("PRAGMA table_info(subscription_plans)");
        const planCols = plansInfo.rows.map(c => c.name);
        
        // Add missing columns to subscription_plans
        const newPlanCols = [
            { name: 'max_products', type: 'INTEGER', def: 'DEFAULT 5' },
            { name: 'max_brands', type: 'INTEGER', def: 'DEFAULT 1' },
            { name: 'verification_access', type: 'BOOLEAN', def: 'DEFAULT 0' },
            { name: 'duration_days', type: 'INTEGER', def: 'DEFAULT 30' },
            { name: 'is_active', type: 'BOOLEAN', def: 'DEFAULT 1' },
            { name: 'description', type: 'TEXT', def: '' }
        ];
        
        for (const col of newPlanCols) {
            if (!planCols.includes(col.name)) {
                await db.query(`ALTER TABLE subscription_plans ADD COLUMN ${col.name} ${col.type} ${col.def}`);
                console.log(`✓ Added ${col.name} column to subscription_plans`);
            } else {
                console.log(`✓ ${col.name} column already exists in subscription_plans`);
            }
        }
        
        // Check existing columns in subscriptions
        const subsInfo = await db.query("PRAGMA table_info(subscriptions)");
        const subCols = subsInfo.rows.map(c => c.name);
        
        // Add missing columns to subscriptions
        const newSubCols = [
            { name: 'auto_renew', type: 'BOOLEAN', def: 'DEFAULT 0' },
            { name: 'updated_at', type: 'DATETIME', def: 'DEFAULT CURRENT_TIMESTAMP' }
        ];
        
        for (const col of newSubCols) {
            if (!subCols.includes(col.name)) {
                await db.query(`ALTER TABLE subscriptions ADD COLUMN ${col.name} ${col.type} ${col.def}`);
                console.log(`✓ Added ${col.name} column to subscriptions`);
            } else {
                console.log(`✓ ${col.name} column already exists in subscriptions`);
            }
        }
        
        // Update existing plans with new limits
        const planUpdates = [
            { name: 'Free', max_products: 3, max_brands: 1, verification_access: 0, duration_days: 30, description: 'Perfect for getting started with basic features' },
            { name: 'Starter', max_products: 20, max_brands: 3, verification_access: 0, duration_days: 30, description: 'Great for small businesses and individual advertisers' },
            { name: 'Professional', max_products: 100, max_brands: 10, verification_access: 1, duration_days: 30, description: 'Ideal for growing businesses with advanced needs' },
            { name: 'Enterprise', max_products: 1000, max_brands: 50, verification_access: 1, duration_days: 30, description: 'Complete solution for large enterprises and agencies' }
        ];
        
        for (const update of planUpdates) {
            await db.query(
                `UPDATE subscription_plans SET max_products = $1, max_brands = $2, verification_access = $3, duration_days = $4, description = $5 WHERE name = $6`,
                [update.max_products, update.max_brands, update.verification_access, update.duration_days, update.description, update.name]
            );
            console.log(`✓ Updated ${update.name} plan with new limits`);
        }
        
        // Create indexes
        const indexes = [
            { name: 'idx_subscriptions_user_id', sql: 'CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id)' },
            { name: 'idx_subscriptions_status', sql: 'CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status)' },
            { name: 'idx_subscriptions_end_date', sql: 'CREATE INDEX IF NOT EXISTS idx_subscriptions_end_date ON subscriptions(end_date)' },
            { name: 'idx_payments_user_id', sql: 'CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)' }
        ];
        
        for (const idx of indexes) {
            await db.query(idx.sql);
            console.log(`✓ Created index ${idx.name}`);
        }
        
        // Verify the changes
        console.log('\n=== Migration Summary ===');
        const plans = await db.query('SELECT * FROM subscription_plans ORDER BY id ASC');
        console.log('\nSubscription Plans:');
        plans.rows.forEach(plan => {
            console.log(`  ${plan.name}: ${plan.price} MAD | Ads: ${plan.max_ads} | Products: ${plan.max_products} | Brands: ${plan.max_brands} | Featured: ${plan.featured_ads} | Analytics: ${plan.analytics_access} | Verification: ${plan.verification_access}`);
        });
        
        console.log('\n✓ Subscription plans update migration applied successfully!');
        
    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applySubUpdate()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });