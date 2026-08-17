const { db } = require("./db");
const fs = require("fs");
const path = require("path");

db.exec(fs.readFileSync(path.join(__dirname, "migrations", "create_erp_system.sql"), "utf8"));
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'erp%'").all();
console.log("ERP tables created:", tables.length);