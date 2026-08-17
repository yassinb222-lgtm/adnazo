const pool = require("../db");

async function check() {
    const result = await pool.query("SELECT name FROM sqlite_master WHERE type = 'table'");
    console.log("Tables:", result.rows.map((row) => row.name).join(", "));
    process.exit(0);
}

check().catch((err) => {
    console.error("Error:", err.message);
    process.exit(1);
});