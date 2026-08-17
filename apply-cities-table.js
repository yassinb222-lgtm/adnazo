const { db } = require("./db");
const fs = require("fs");
const path = require("path");

db.pragma("foreign_keys = OFF");
db.exec(fs.readFileSync(path.join(__dirname, "migrations", "create_cities_table.sql"), "utf8"));
db.pragma("foreign_keys = ON");
const cols = db.prepare("PRAGMA table_info(cities)").all().map(c => c.name + ":" + c.type).join(", ");
const count = db.prepare("SELECT COUNT(*) c FROM cities").get().c;
console.log("cities schema:", cols);
console.log("Cities:", count);