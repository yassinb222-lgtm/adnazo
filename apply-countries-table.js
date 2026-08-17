const { db } = require("./db");
const fs = require("fs");
const path = require("path");

db.pragma("foreign_keys = OFF");
db.exec(fs.readFileSync(path.join(__dirname, "migrations", "create_countries_table.sql"), "utf8"));
db.pragma("foreign_keys = ON");
const cols = db.prepare("PRAGMA table_info(countries)").all().map(c => c.name + ":" + c.type).join(", ");
const count = db.prepare("SELECT COUNT(*) c FROM countries").get().c;
console.log("countries schema:", cols);
console.log("Countries:", count);