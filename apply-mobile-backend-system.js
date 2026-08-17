const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyMobileBackendSystem() {
    console.log("Applying Enterprise Mobile Backend System...");

    const tablesToDrop = [
        "mobile_devices", "mobile_auth_tokens", "mobile_push_tokens", "fcm_tokens", "deep_links",
        "qr_codes", "mobile_analytics", "mobile_app_versions", "app_versions", "offline_cache", "mobile_sync_logs", "mobile_messages"
    ];
    for (const table of tablesToDrop) {
        try { db.exec(`DROP TABLE IF EXISTS ${table}`); } catch (err) {}
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_mobile_backend_system.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise Mobile Backend tables created successfully!");
    } catch (err) {
        console.error("Failed to apply mobile backend system:", err.message);
        process.exit(1);
    }
}

applyMobileBackendSystem().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });