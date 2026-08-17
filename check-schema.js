const Database = require('better-sqlite3');
const db = new Database('./adsmarket.db');

const tables = ['categories', 'brands', 'products', 'ads'];
const rows = db.prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name IN ('categories','brands','products','ads')").all();

rows.forEach(r => {
  console.log('--- ' + r.name + ' ---');
  console.log(r.sql);
  console.log('');
});

// Also check column info for each table
tables.forEach(t => {
  try {
    const cols = db.prepare(`PRAGMA table_info(${t})`).all();
    console.log(`--- ${t} columns ---`);
    cols.forEach(c => console.log(`  ${c.name} (${c.type})`));
    console.log('');
  } catch(e) {
    console.log(`Table ${t} not found`);
  }
});