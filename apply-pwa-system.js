const fs = require("fs");
const path = require("path");
const { db } = require("./db");

async function applyPwaSystem() {
    console.log("Applying PWA & Mobile API System...");

    try {
        const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_pwa_system.sql"), "utf8");

        // Remove SQL comments
        const cleanedSql = sql
            .split("\n")
            .filter(line => !line.trim().startsWith("--"))
            .join("\n");

        // Split SQL by statements
        const statements = cleanedSql
            .split(";")
            .map(s => s.trim())
            .filter(s => s.length > 0);

        for (const statement of statements) {
            try {
                db.exec(statement);
                console.log(`Executed: ${statement.substring(0, 80)}...`);
            } catch (err) {
                if (err.message.includes("already exists")) {
                    console.log(`Skipped (already exists): ${statement.substring(0, 80)}...`);
                } else {
                    console.error(`Error executing: ${statement.substring(0, 80)}...`);
                    console.error(err.message);
                }
            }
        }

        console.log("PWA & Mobile API System applied successfully!");
    } catch (err) {
        console.error("Failed to apply PWA system:", err);
        process.exit(1);
    }
}

applyPwaSystem();