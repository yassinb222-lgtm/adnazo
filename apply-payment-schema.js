const { db } = require("./db");
const fs = require("fs");
const path = require("path");

function applyMigration(file) {
    console.log(`Applying ${file}...`);
    const sql = fs.readFileSync(path.join(__dirname, "migrations", file), "utf8");
    db.exec(sql);
    console.log(`Applied ${file} successfully!`);
}

async function applyPaymentSchema() {
    try {
        applyMigration("update_wallets_decimal.sql");
        applyMigration("update_wallet_transactions_decimal.sql");
        applyMigration("update_payment_transactions_schema.sql");
        console.log("Payment schema updates applied successfully!");
    } catch (err) {
        console.error("Failed to apply payment schema updates:", err.message);
        process.exit(1);
    }
}

applyPaymentSchema().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });