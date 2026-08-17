// Apply the campaign schema expansion migration (idempotent)
// Adds campaign-service columns if they do not already exist.
const { db } = require("./db");

const cols = db.prepare("PRAGMA table_info(campaigns)").all();
const existing = cols.map(function (c) { return c.name; });

const columns = [
    { name: "ad_id", ddl: "ALTER TABLE campaigns ADD COLUMN ad_id INTEGER" },
    { name: "cpc", ddl: "ALTER TABLE campaigns ADD COLUMN cpc DECIMAL(10,2) DEFAULT 0" },
    { name: "cpm", ddl: "ALTER TABLE campaigns ADD COLUMN cpm DECIMAL(10,2) DEFAULT 0" },
    { name: "impressions", ddl: "ALTER TABLE campaigns ADD COLUMN impressions INTEGER DEFAULT 0" },
    { name: "clicks", ddl: "ALTER TABLE campaigns ADD COLUMN clicks INTEGER DEFAULT 0" },
    { name: "start_date", ddl: "ALTER TABLE campaigns ADD COLUMN start_date DATETIME DEFAULT 0" },
    { name: "end_date", ddl: "ALTER TABLE campaigns ADD COLUMN end_date DATETIME" }
];

let added = 0;
for (const col of columns) {
    if (!existing.includes(col.name)) {
        db.prepare(col.ddl).run();
        console.log("ADDED: " + col.name);
        added++;
    } else {
        console.log("EXISTS: " + col.name);
    }
}

const verify = db.prepare("PRAGMA table_info(campaigns)").all();
console.log("campaigns columns:", verify.map(function (c) { return c.name; }).join(", "));
console.log("Columns added: " + added);