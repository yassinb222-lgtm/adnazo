const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyWalletsDecimal() {
    console.log("Applying wallets DECIMAL(14,2) precision update...");

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "update_wallets_decimal.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Wallets table updated to DECIMAL(14,2) successfully!");
    } catch (err) {
        console.error("Failed to apply wallets decimal update:", err.message);
        process.exit(1);
    }
}

applyWalletsDecimal().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });