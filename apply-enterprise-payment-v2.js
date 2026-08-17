const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyEnterprisePaymentV2() {
    console.log("Applying Enterprise Payment System v2...");

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "update_enterprise_payment_system_v2.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise Payment System v2 applied successfully!");
        console.log(" - Added enterprise_invoices table");
        console.log(" - Added vendor_payout_methods table");
        console.log(" - Added currency_exchange_rates table");
        console.log(" - Added payment_fraud_rules table");
        console.log(" - Seeded payment providers");
        console.log(" - Seeded exchange rates");
        console.log(" - Seeded fraud rules");
    } catch (err) {
        console.error("Failed to apply payment system v2:", err.message);
        process.exit(1);
    }
}

applyEnterprisePaymentV2().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });