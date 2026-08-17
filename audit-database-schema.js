const { db } = require("./db");
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log("=== DATABASE SCHEMA AUDIT ===\n");
console.log("Total tables: " + tables.length + "\n");
tables.forEach(t => {
  const cols = db.prepare(`PRAGMA table_info(${t.name})`).all();
  console.log(`TABLE: ${t.name} (${cols.length} cols)`);
  cols.forEach(c => console.log(`  - ${c.name} ${c.type}${c.pk ? ' PK' : ''}`));
  console.log("");
});
process.exit(0);