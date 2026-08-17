// ============================================
// Adnazo — Apply countries schema repair
// Phase 12.4: Database Schema Repair
// Idempotent: safe to run multiple times
// ============================================
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "adsmarket.db"));
db.pragma("journal_mode = WAL");

function getColumns(table) {
    return db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
}

function hasIndex(name) {
    const row = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name=?").get(name);
    return !!row;
}

console.log("=== Repairing countries table schema ===");

// 1. Add name_ar column if missing
const cols = getColumns("countries");
if (!cols.includes("name_ar")) {
    db.exec("ALTER TABLE countries ADD COLUMN name_ar TEXT");
    console.log("  + Added column: name_ar");
} else {
    console.log("  = Column name_ar already exists, skipping");
}

// 2. Add name_en column if missing
if (!cols.includes("name_en")) {
    db.exec("ALTER TABLE countries ADD COLUMN name_en TEXT");
    console.log("  + Added column: name_en");
} else {
    console.log("  = Column name_en already exists, skipping");
}

// 3. Backfill name_en = name where null/empty
const backfillEn = db.prepare("UPDATE countries SET name_en = name WHERE name_en IS NULL OR name_en = ''").run();
console.log(`  ~ Backfilled name_en: ${backfillEn.changes} rows`);

// 4. Backfill name_ar = name where null/empty
const backfillAr = db.prepare("UPDATE countries SET name_ar = name WHERE name_ar IS NULL OR name_ar = ''").run();
console.log(`  ~ Backfilled name_ar: ${backfillAr.changes} rows`);

// 5. Create indexes if missing
if (!hasIndex("idx_countries_name_ar")) {
    db.exec("CREATE INDEX idx_countries_name_ar ON countries(name_ar)");
    console.log("  + Created index: idx_countries_name_ar");
} else {
    console.log("  = Index idx_countries_name_ar already exists, skipping");
}

if (!hasIndex("idx_countries_name_en")) {
    db.exec("CREATE INDEX idx_countries_name_en ON countries(name_en)");
    console.log("  + Created index: idx_countries_name_en");
} else {
    console.log("  = Index idx_countries_name_en already exists, skipping");
}

if (!hasIndex("idx_countries_iso_code")) {
    db.exec("CREATE INDEX idx_countries_iso_code ON countries(iso_code)");
    console.log("  + Created index: idx_countries_iso_code");
} else {
    console.log("  = Index idx_countries_iso_code already exists, skipping");
}

// 6. Verify
const finalCols = getColumns("countries");
console.log("\n=== Verification ===");
console.log("countries columns:", finalCols.join(", "));
const count = db.prepare("SELECT COUNT(*) as c FROM countries").get();
console.log("countries row count:", count.c);
const nullAr = db.prepare("SELECT COUNT(*) as c FROM countries WHERE name_ar IS NULL OR name_ar = ''").get();
const nullEn = db.prepare("SELECT COUNT(*) as c FROM countries WHERE name_en IS NULL OR name_en = ''").get();
console.log("rows with null/empty name_ar:", nullAr.c);
console.log("rows with null/empty name_en:", nullEn.c);

db.close();
console.log("\n=== Migration complete ===");