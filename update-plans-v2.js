const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Updating subscription plans...');

try {
    // Clear existing plans
    db.prepare("DELETE FROM subscription_plans").run();
    console.log('Cleared existing plans');

    // Insert the exact plans provided
    const insert = db.prepare(`
        INSERT INTO subscription_plans
        (name, price, billing_cycle, ads_limit, featured_ads_limit, sponsored_ads_limit, analytics_access, verification_access)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const plans = [
        ['Free', 0, 'monthly', 20, 0, 0, 0, 0],
        ['Starter', 9.99, 'monthly', 100, 10, 5, 1, 0],
        ['Professional', 29.99, 'monthly', 1000, 100, 50, 1, 1],
        ['Enterprise', 99.99, 'monthly', 999999, 999999, 999999, 1, 1]
    ];

    for (const plan of plans) {
        insert.run(...plan);
    }
    console.log('Inserted ' + plans.length + ' plans');

    // Verify
    const result = db.prepare("SELECT id, name, price, billing_cycle, ads_limit, featured_ads_limit, sponsored_ads_limit, analytics_access, verification_access FROM subscription_plans").all();
    console.log('\nPlans in database:');
    result.forEach(p => {
        console.log('  - ' + p.name + ' ($' + p.price + '): ads=' + p.ads_limit + ', featured=' + p.featured_ads_limit + ', sponsored=' + p.sponsored_ads_limit + ', analytics=' + p.analytics_access + ', verification=' + p.verification_access);
    });

    console.log('\nUpdate completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}