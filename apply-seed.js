const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, 'adsmarket.db');
const sqlPath = path.join(__dirname, 'migrations', 'seed_marketplace_data.sql');

console.log('Reading SQL file...');
const sql = fs.readFileSync(sqlPath, 'utf8');
console.log('SQL file size: ' + (sql.length / 1024).toFixed(1) + ' KB');

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

// Split SQL into individual statements (split on semicolons followed by newline)
// But be careful with semicolons inside string values
const statements = [];
let current = '';
let inString = false;
let stringChar = null;

for (let i = 0; i < sql.length; i++) {
  const ch = sql[i];
  
  if (!inString && (ch === "'" )) {
    inString = true;
    stringChar = ch;
    current += ch;
  } else if (inString && ch === stringChar) {
    // Check for escaped quote (doubled)
    if (sql[i + 1] === "'") {
      current += ch + sql[i + 1];
      i++; // skip next
    } else {
      inString = false;
      stringChar = null;
      current += ch;
    }
  } else if (!inString && ch === ';') {
    current += ch;
    statements.push(current.trim());
    current = '';
  } else {
    current += ch;
  }
}

// Add any remaining content
if (current.trim()) {
  statements.push(current.trim());
}

// Filter out empty statements, keep statements that contain SQL keywords
const execStatements = statements.filter(s => s.length > 0 && /INSERT|CREATE|UPDATE|DELETE/i.test(s));

console.log('Total statements to execute: ' + execStatements.length);

let success = 0;
let failed = 0;
const errors = [];

const transaction = db.transaction(() => {
  for (let i = 0; i < execStatements.length; i++) {
    const stmt = execStatements[i];
    try {
      db.exec(stmt);
      success++;
    } catch (err) {
      failed++;
      if (errors.length < 5) {
        errors.push({ statement: i + 1, error: err.message, preview: stmt.substring(0, 100) });
      }
    }
  }
});

try {
  transaction();
  console.log('\n✅ Seed data applied successfully!');
  console.log('   Statements executed: ' + success);
  if (failed > 0) {
    console.log('   Failed: ' + failed);
    console.log('   First errors:');
    errors.forEach(e => {
      console.log('     Statement ' + e.statement + ': ' + e.error);
      console.log('     Preview: ' + e.preview + '...');
    });
  }
} catch (err) {
  console.error('❌ Transaction failed:', err.message);
}

// Verify counts
console.log('\n--- Verification ---');
const tables = ['advertisers', 'categories', 'brands', 'products', 'ads'];
for (const t of tables) {
  try {
    const count = db.prepare('SELECT COUNT(*) as count FROM ' + t).get();
    console.log('  ' + t + ': ' + count.count);
  } catch (e) {
    console.log('  ' + t + ': table not found');
  }
}

db.close();