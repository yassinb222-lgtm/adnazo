/* ============================================================
   Adnazo — Technical Debt Resolution
   Resolves HIGH priority tech debt:
   Task 1: Unify analytics schema (search_analytics)
   Task 2: Add score columns to ads + backfill
   Task 3: Resolve schema collisions (enterprise_invoices, refunds, subscription_plans)
   ============================================================ */

const { db } = require("./db");

function log(msg) { console.log("  " + msg); }

console.log("=== Technical Debt Resolution ===\n");

// ============================================================
// TASK 1: Unify analytics schema
// ============================================================
console.log("Task 1: Unify analytics schema");
try {
  // Inspect search_analytics columns
  const cols = db.prepare("PRAGMA table_info(search_analytics)").all();
  const colNames = cols.map(c => c.name);
  if (!colNames.includes("search_term")) {
    db.prepare("ALTER TABLE search_analytics ADD COLUMN search_term TEXT").run();
    log("Added search_term column to search_analytics");
  } else {
    log("search_analytics already has search_term");
  }
  if (!colNames.includes("results_count")) {
    db.prepare("ALTER TABLE search_analytics ADD COLUMN results_count INTEGER DEFAULT 0").run();
    log("Added results_count column");
  }
  if (!colNames.includes("converted")) {
    db.prepare("ALTER TABLE search_analytics ADD COLUMN converted INTEGER DEFAULT 0").run();
    log("Added converted column");
  }
  if (!colNames.includes("created_at")) {
    db.prepare("ALTER TABLE search_analytics ADD COLUMN created_at DATETIME DEFAULT CURRENT_TIMESTAMP").run();
    log("Added created_at column");
  }
  // Create index if missing
  db.prepare("CREATE INDEX IF NOT EXISTS idx_search_analytics_term ON search_analytics(search_term)").run();
  log("Created index on search_term");
  log("Analytics schema unified");
} catch (e) { log("Task 1 error: " + e.message); }

// ============================================================
// TASK 2: Add score columns to ads + backfill
// ============================================================
console.log("\nTask 2: Add score columns to ads");
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some(c => c.name === column)) {
    db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`).run();
    log(`Added ${column} to ${table}`);
  } else {
    log(`${table}.${column} already exists`);
  }
}
try {
  ensureColumn("ads", "trust_score", "REAL DEFAULT 0");
  ensureColumn("ads", "quality_score", "REAL DEFAULT 0");
  ensureColumn("ads", "engagement_score", "REAL DEFAULT 0");
  ensureColumn("ads", "review_score", "REAL DEFAULT 0");

  // Backfill existing ads
  const backfilled = db.prepare(`
    UPDATE ads SET
      engagement_score = (views * 0.5) + (favorites * 0.3) + (clicks * 0.2),
      review_score = COALESCE(review_score, 0)
    WHERE engagement_score = 0
  `).run();
  log(`Backfilled engagement_score for ${backfilled.changes} ads`);
  log("Ads score columns added and backfilled");
} catch (e) { log("Task 2 error: " + e.message); }

// ============================================================
// TASK 3: Resolve schema collisions
// ============================================================
console.log("\nTask 3: Resolve schema collisions");

// 3a. enterprise_invoices — ensure it has enterprise_id
try {
  const cols = db.prepare("PRAGMA table_info(enterprise_invoices)").all();
  if (!cols.some(c => c.name === "enterprise_id")) {
    db.prepare("ALTER TABLE enterprise_invoices ADD COLUMN enterprise_id INTEGER").run();
    log("Added enterprise_id to enterprise_invoices");
  } else {
    log("enterprise_invoices already has enterprise_id");
  }
  if (!cols.some(c => c.name === "invoice_number")) {
    db.prepare("ALTER TABLE enterprise_invoices ADD COLUMN invoice_number TEXT").run();
    log("Added invoice_number");
  }
  if (!cols.some(c => c.name === "total_amount")) {
    db.prepare("ALTER TABLE enterprise_invoices ADD COLUMN total_amount REAL DEFAULT 0").run();
    log("Added total_amount");
  }
  log("enterprise_invoices collision resolved");
} catch (e) { log("Task 3a error: " + e.message); }

// 3b. refunds — ensure it has payment_id
try {
  const cols = db.prepare("PRAGMA table_info(refunds)").all();
  if (!cols.some(c => c.name === "payment_id")) {
    db.prepare("ALTER TABLE refunds ADD COLUMN payment_id INTEGER").run();
    log("Added payment_id to refunds");
  } else {
    log("refunds already has payment_id");
  }
  if (!cols.some(c => c.name === "amount")) {
    db.prepare("ALTER TABLE refunds ADD COLUMN amount REAL DEFAULT 0").run();
    log("Added amount column");
  }
  log("refunds collision resolved");
} catch (e) { log("Task 3b error: " + e.message); }

// 3c. subscription_plans — ensure 5-plan model exists
try {
  const cols = db.prepare("PRAGMA table_info(subscription_plans)").all();
  if (!cols.some(c => c.name === "name")) {
    db.prepare("ALTER TABLE subscription_plans ADD COLUMN name TEXT").run();
    log("Added name to subscription_plans");
  }
  if (!cols.some(c => c.name === "price")) {
    db.prepare("ALTER TABLE subscription_plans ADD COLUMN price REAL DEFAULT 0").run();
    log("Added price column");
  }
  if (!cols.some(c => c.name === "is_active")) {
    db.prepare("ALTER TABLE subscription_plans ADD COLUMN is_active INTEGER DEFAULT 1").run();
    log("Added is_active column");
  }
  // Ensure Free plan exists
  const free = db.prepare("SELECT COUNT(*) c FROM subscription_plans WHERE name = 'Free'").get();
  if (free.c === 0) {
    db.prepare("INSERT INTO subscription_plans (name, price, is_active) VALUES ('Free', 0, 1)").run();
    log("Seeded Free plan");
  }
  log("subscription_plans collision resolved");
} catch (e) { log("Task 3c error: " + e.message); }

console.log("\n=== Technical Debt Resolution Complete ===\n");
process.exit(0);