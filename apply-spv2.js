const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Applying subscription_plans v2 migration...');

try {
    const migrationSQL = fs.readFileSync(path.join(__dirname, 'migrations', 'recreate_subscription_plans_v2.sql'), 'utf8');
    db.exec(migrationSQL);
    console.log('subscription_plans table recreated successfully');

    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subscription_plans'").get();
    console.log('Table exists:', !!tableExists);

    if (tableExists) {
        const columns = db.prepare("PRAGMA table_info(subscription_plans)").all();
        console.log('Columns:');
        columns.forEach(col => console.log('  - ' + col.name + ' (' + col.type + ')'));
        
        const plans = db.prepare("SELECT id, name, price, billing_cycle, ads_limit, featured_ads_limit, sponsored_ads_limit, analytics_access, verification_access FROM subscription_plans").all();
        console.log('\nSeeded plans:');
        plans.forEach(p => console.log('  - ' + p.name + ' (' + p.billing_cycle + '): $' + p.price + ', ads: ' + p.ads_limit + ', featured: ' + p.featured_ads_limit + ', sponsored: ' + p.sponsored_ads_limit));
    }

    console.log('\nMigration completed');
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}