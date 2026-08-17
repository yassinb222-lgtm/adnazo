const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyEnterprisePaymentSystem() {
    console.log("Applying Enterprise Payment System...");

    const tablesToDrop = [
        "payment_providers", "payment_methods", "payment_transactions", "wallets",
        "wallet_transactions", "vendor_payouts", "revenue_shares", "recurring_billing",
        "financial_analytics", "payment_fraud_flags"
    ];
    for (const table of tablesToDrop) {
        try { db.exec(`DROP TABLE IF EXISTS ${table}`); } catch (err) {}
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_enterprise_payment_system.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise Payment System tables created successfully!");
    } catch (err) {
        console.error("Failed to apply payment system:", err.message);
        process.exit(1);
    }
}

applyEnterprisePaymentSystem().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });