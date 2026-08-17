const { db } = require("./db");
const fs = require("fs");
const path = require("path");

function applyMigration(file) {
    console.log(`Applying ${file}...`);
    const sql = fs.readFileSync(path.join(__dirname, "migrations", file), "utf8");
    db.exec(sql);
    console.log(`Applied ${file} successfully!`);
}

async function applyWalletPrecision() {
    try {
        applyMigration("update_wallets_decimal.sql");
        applyMigration("update_wallet_transactions_decimal.sql");
        console.log("Wallet precision updates applied successfully!");
    } catch (err) {
        console.error("Failed to apply wallet precision updates:", err.message);
        process.exit(1);
    }
}

applyWalletPrecision().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });