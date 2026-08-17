const db = require('./db');

async function updateSubscriptionPlans() {
    console.log('=== Updating Subscription Plans ===\n');
    
    try {
        // Clear existing plans
        await db.query('DELETE FROM subscription_plans');
        console.log('✓ Cleared existing plans');
        
        // Insert new plans
        const plans = [
            ['FREE', 0, 5, 10, 1, 0, 0, 0],
            ['STARTER', 99, 50, 100, 5, 2, 1, 0],
            ['PRO', 299, 500, 1000, 20, 10, 1, 1],
            ['ENTERPRISE', 999, 999999, 999999, 999999, 1000, 1, 1]
        ];
        
        for (const plan of plans) {
            await db.query(
                `INSERT INTO subscription_plans (name, price, max_ads, max_products, max_brands, featured_ads_limit, analytics_access, verification_access)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                plan
            );
            console.log(`✓ Inserted ${plan[0]} plan`);
        }
        
        // Verify the data
        console.log('\n=== Migration Summary ===');
        const result = await db.query('SELECT * FROM subscription_plans ORDER BY id ASC');
        console.log('\nSubscription Plans:');
        result.rows.forEach(plan => {
            console.log(`  ${plan.name}: ${plan.price} MAD | Ads: ${plan.max_ads} | Products: ${plan.max_products} | Brands: ${plan.max_brands} | Featured: ${plan.featured_ads_limit} | Analytics: ${plan.analytics_access} | Verification: ${plan.verification_access}`);
        });
        
        console.log('\n✓ Subscription plans updated successfully!');
        
    } catch (err) {
        console.error('Error updating subscription plans:', err.message);
        throw err;
    }
}

updateSubscriptionPlans()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });