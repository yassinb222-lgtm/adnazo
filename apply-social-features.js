const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applySocialFeatures() {
    console.log("Applying Enterprise Social Features & Followers System...");

    // Drop old separate tables and recreate with unified tables
    const tablesToDrop = [
        "advertiser_followers",
        "product_followers",
        "brand_followers",
        "ad_likes",
        "product_likes",
        "saved_items",
        "shares",
        "activity_feed",
        "trending_activity"
    ];

    for (const table of tablesToDrop) {
        try {
            db.exec(`DROP TABLE IF EXISTS ${table}`);
        } catch (err) {
            // Ignore errors
        }
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_social_features_system.sql"), "utf8");

    // Execute the entire SQL file using better-sqlite3's exec method
    // which handles multi-statement SQL correctly
    try {
        db.exec(sql);
        console.log("Social features tables created successfully!");
    } catch (err) {
        console.error("Failed to apply social features:", err.message);
        process.exit(1);
    }
}

applySocialFeatures()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("Failed to apply social features:", err);
        process.exit(1);
    });