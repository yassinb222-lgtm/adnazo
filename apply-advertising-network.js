const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyAdvertisingNetwork() {
    console.log("Applying Enterprise Advertising Network...");

    const tablesToDrop = ["campaigns", "campaign_ads", "sponsored_ads", "premium_ads", "ad_impressions", "ad_clicks", "ad_performance", "ad_conversions", "advertiser_billing"];
    for (const table of tablesToDrop) {
        try { db.exec(`DROP TABLE IF EXISTS ${table}`); } catch (err) {}
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_advertising_network.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise Advertising Network tables created successfully!");
    } catch (err) {
        console.error("Failed to apply advertising network:", err.message);
        process.exit(1);
    }
}

applyAdvertisingNetwork().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });