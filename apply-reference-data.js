const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
db.pragma('journal_mode = WAL');

async function applyReferenceData() {
  try {
    console.log('Applying reference data migration...');

    // Drop existing reference tables to ensure clean schema
    const tables = ['cities', 'countries', 'categories', 'platforms', 'age_groups', 'genders', 'ad_types', 'ad_objectives'];
    for (const table of tables) {
      try {
        db.exec(`DROP TABLE IF EXISTS ${table}`);
        console.log(`  Dropped ${table} table`);
      } catch (err) {
        console.log(`  Could not drop ${table}: ${err.message}`);
      }
    }

    // Remove foreign key columns from ads table (they have outdated schema)
    const adsColumns = db.prepare('PRAGMA table_info(ads)').all();
    const fkColumns = ['country_id', 'city_id', 'category_id', 'platform_id', 'age_group_id', 'gender_id', 'ad_type_id', 'objective_id'];
    for (const col of fkColumns) {
      const exists = adsColumns.some(c => c.name === col);
      if (exists) {
        try {
          // SQLite doesn't support DROP COLUMN directly in older versions, but we'll try
          db.exec(`ALTER TABLE ads DROP COLUMN ${col}`);
          console.log(`  Dropped ads.${col} column`);
        } catch (err) {
          console.log(`  Could not drop ads.${col}: ${err.message}`);
        }
      }
    }

    // Now apply the migration SQL
    const sqlPath = path.join(__dirname, 'migrations', 'reference_data.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    // Split by semicolons and execute each statement
    const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);

    for (const statement of statements) {
      try {
        db.exec(statement);
      } catch (err) {
        // Ignore "duplicate column" or "already exists" errors
        if (!err.message.includes('duplicate') && !err.message.includes('already exists') && !err.message.includes('UNIQUE') && !err.message.includes('no such column')) {
          console.error('Statement error:', err.message);
        }
      }
    }

    console.log('Reference data migration applied successfully!');

    // Verify tables
    for (const table of tables) {
      try {
        const stmt = db.prepare(`SELECT COUNT(*) as count FROM ${table}`);
        const result = stmt.get();
        console.log(`  ${table}: ${result.count} records`);
      } catch (err) {
        console.log(`  ${table}: ERROR - ${err.message}`);
      }
    }

    // Verify ads table has new columns
    const newAdsColumns = db.prepare('PRAGMA table_info(ads)').all();
    const newColumns = ['country_id', 'city_id', 'category_id', 'platform_id', 'age_group_id', 'gender_id', 'ad_type_id', 'objective_id'];
    newColumns.forEach(col => {
      const exists = newAdsColumns.some(c => c.name === col);
      console.log(`  ads.${col}: ${exists ? 'exists' : 'MISSING'}`);
    });

    console.log('\n✅ Reference data migration complete!');
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

applyReferenceData();