const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyEnterpriseSubscriptionMonetization() {
    console.log("Applying Enterprise Subscription & Monetization System...");

    // Drop potentially conflicting tables
    const tablesToDrop = [
        "subscription_plans",
        "user_subscriptions",
        "featured_ads",
        "pinned_ads",
        "coupons",
        "payments",
        "invoices"
    ];

    for (const table of tablesToDrop) {
        try {
            db.exec(`DROP TABLE IF EXISTS ${table}`);
        } catch (err) {
            // Ignore errors
        }
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_enterprise_subscription_monetization.sql"), "utf8");

    try {
        db.exec(sql);
        console.log("Enterprise Subscription & Monetization tables created successfully!");
    } catch (err) {
        console.error("Failed to apply enterprise subscription & monetization:", err.message);
        process.exit(1);
    }
}

applyEnterpriseSubscriptionMonetization()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("Failed to apply enterprise subscription & monetization:", err);
        process.exit(1);
    });