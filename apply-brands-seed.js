const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
db.pragma('journal_mode = WAL');

async function applyBrandsSeed() {
  try {
    console.log('Applying extended brands seed...');

    // Check if brands table exists
    const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='brands'").get();
    if (!tableExists) {
      console.error('❌ brands table does not exist. Run migrations/create_brands_table.sql first.');
      process.exit(1);
    }

    // Count before
    const before = db.prepare('SELECT COUNT(*) as count FROM brands').get();
    console.log(`  Brands before: ${before.count}`);

    // Read and execute the migration SQL
    const sqlPath = path.join(__dirname, 'migrations', 'seed_brands_extended.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    db.exec(sql);

    // Count after
    const after = db.prepare('SELECT COUNT(*) as count FROM brands').get();
    console.log(`  Brands after: ${after.count}`);
    console.log(`  Added: ${after.count - before.count} new brands`);

    // List all brands
    const brands = db.prepare('SELECT id, name, country FROM brands ORDER BY id').all();
    console.log('\n📋 All brands:');
    brands.forEach(b => {
      console.log(`  ${b.id}. ${b.name} (${b.country || '—'})`);
    });

    console.log('\n✅ Extended brands seed applied successfully!');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

applyBrandsSeed();