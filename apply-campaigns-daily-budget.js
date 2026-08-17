// Apply the daily_budget migration (idempotent)
const { db } = require("./db");
const cols = db.prepare("PRAGMA table_info(campaigns)").all();
const has = cols.some(function (c) { return c.name === "daily_budget"; });
if (!has) {
    db.prepare("ALTER TABLE campaigns ADD COLUMN daily_budget DECIMAL(10,2) DEFAULT 0").run();
    console.log("MIGRATION APPLIED: daily_budget column added to campaigns");
} else {
    console.log("daily_budget column already exists");
}
const verify = db.prepare("PRAGMA table_info(campaigns)").all();
console.log("campaigns columns:", verify.map(function (c) { return c.name; }).join(", "));