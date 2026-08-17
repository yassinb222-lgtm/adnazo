const { db } = require("./db");

// Drop existing refunds table (from marketplace service) and recreate with requested schema
db.exec(`
    DROP TABLE IF EXISTS refunds;
    CREATE TABLE refunds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_id INTEGER,
        amount DECIMAL(14,2),
        reason TEXT,
        status VARCHAR(50) DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
`);

const cols = db.prepare("PRAGMA table_info(refunds)").all().map(c => c.name + ":" + c.type).join(", ");
console.log("Refunds table created:", cols);