const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
db.pragma('journal_mode = WAL');

async function applyCategoriesSeed() {
  try {
    console.log('Applying extended categories seed...');

    // Check if categories table exists
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='categories'").get();
    if (!tableExists) {
      console.error('❌ categories table does not exist. Run apply-reference-data.js first.');
      process.exit(1);
    }

    // Count before
    const before = db.prepare('SELECT COUNT(*) as count FROM categories').get();
    console.log(`  Categories before: ${before.count}`);

    // Read and execute the migration SQL
    const sqlPath = path.join(__dirname, 'migrations', 'seed_categories_extended.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    db.exec(sql);

    // Count after
    const after = db.prepare('SELECT COUNT(*) as count FROM categories').get();
    console.log(`  Categories after: ${after.count}`);
    console.log(`  Added: ${after.count - before.count} new categories`);

    // List all categories
    const categories = db.prepare('SELECT id, name, icon FROM categories ORDER BY id').all();
    console.log('\n📋 All categories:');
    categories.forEach(c => {
      console.log(`  ${c.id}. ${c.name} (${c.icon})`);
    });

    console.log('\n✅ Extended categories seed applied successfully!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

applyCategoriesSeed();