const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyEnterpriseVerificationTrust() {
    console.log("Applying Enterprise Verification & Trust System...");

    // Drop potentially conflicting tables
    const tablesToDrop = [
        "verification_badges",
        "user_badges",
        "trust_scores",
        "verification_requests",
        "verification_documents"
    ];

    for (const table of tablesToDrop) {
        try {
            db.exec(`DROP TABLE IF EXISTS ${table}`);
        } catch (err) {
            // Ignore errors
        }
    }

    // Add verified column to users table if it doesn't exist
    try {
        const userColumns = db.prepare("PRAGMA table_info(users)").all();
        const hasVerified = userColumns.some((col) => col.name === "verified");
        if (!hasVerified) {
            db.exec("ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 0");
            console.log("Added verified column to users table");
        }
    } catch (err) {
        console.error("Failed to add verified column to users:", err.message);
    }

    // Add verified column to brands table if it doesn't exist
    try {
        const brandColumns = db.prepare("PRAGMA table_info(brands)").all();
        const hasBrandVerified = brandColumns.some((col) => col.name === "verified");
        if (!hasBrandVerified) {
            db.exec("ALTER TABLE brands ADD COLUMN verified INTEGER DEFAULT 0");
            console.log("Added verified column to brands table");
        }
    } catch (err) {
        console.error("Failed to add verified column to brands:", err.message);
    }

    // Add verified column to advertisers table if it doesn't exist
    try {
        const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
        const hasAdvertiserVerified = advertiserColumns.some((col) => col.name === "verified");
        if (!hasAdvertiserVerified) {
            db.exec("ALTER TABLE advertisers ADD COLUMN verified INTEGER DEFAULT 0");
            console.log("Added verified column to advertisers table");
        }
    } catch (err) {
        console.error("Failed to add verified column to advertisers:", err.message);
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_enterprise_verification_trust.sql"), "utf8");

    try {
        db.exec(sql);
        console.log("Enterprise Verification & Trust tables created successfully!");
    } catch (err) {
        console.error("Failed to apply enterprise verification & trust:", err.message);
        process.exit(1);
    }
}

applyEnterpriseVerificationTrust()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("Failed to apply enterprise verification & trust:", err);
        process.exit(1);
    });