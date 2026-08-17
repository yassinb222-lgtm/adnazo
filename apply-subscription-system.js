const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
db.pragma('journal_mode = WAL');

async function applySubscriptionSystem() {
  try {
    console.log('Applying subscription system migration...');

    // Drop existing tables to ensure clean schema
    const tables = ['payments', 'subscriptions', 'user_subscriptions', 'subscription_plans'];
    for (const table of tables) {
      try {
        db.exec(`DROP TABLE IF EXISTS ${table}`);
        console.log(`  Dropped ${table} table`);
      } catch (err) {
        console.log(`  Could not drop ${table}: ${err.message}`);
      }
    }

    // Read and execute the migration SQL
    const sqlPath = path.join(__dirname, 'migrations', 'create_subscription_system.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    // Split by semicolons and execute each statement
    const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);

    for (const statement of statements) {
      try {
        db.exec(statement);
      } catch (err) {
        if (!err.message.includes('already exists') && !err.message.includes('duplicate')) {
          console.error('Statement error:', err.message);
        }
      }
    }

    console.log('✅ Subscription system migration applied!');

    // Verify tables
    const verifyTables = ['payments', 'subscriptions', 'subscription_plans'];
    for (const table of verifyTables) {
      try {
        const stmt = db.prepare(`SELECT COUNT(*) as count FROM ${table}`);
        const result = stmt.get();
        console.log(`  ${table}: ${result.count} records`);
      } catch (err) {
        console.log(`  ${table}: ERROR - ${err.message}`);
      }
    }

    // List plans
    const plans = db.prepare('SELECT id, name, price, max_ads, max_images, featured_ads, analytics_access, priority_support FROM subscription_plans ORDER BY id').all();
    console.log('\n📋 Subscription Plans:');
    plans.forEach(p => {
      console.log(`  ${p.id}. ${p.name} - ${p.price} MAD, max ${p.max_ads === 999999 ? '∞' : p.max_ads} ads, max ${p.max_images === 999999 ? '∞' : p.max_images} images, featured: ${p.featured_ads ? 'yes' : 'no'}, analytics: ${p.analytics_access ? 'yes' : 'no'}, priority: ${p.priority_support ? 'yes' : 'no'}`);
    });

    console.log('\n✅ Subscription system setup complete!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

applySubscriptionSystem();