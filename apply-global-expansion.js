const { db } = require("./db");
const fs = require("fs");
const path = require("path");

db.exec(fs.readFileSync(path.join(__dirname, "migrations", "create_global_expansion_system.sql"), "utf8"));
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('taxes','regions','shipping_zones','geo_targets','cookie_consents','gdpr_requests','terms_documents')").all();
console.log("Global expansion tables:", tables.length);