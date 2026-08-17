const { db } = require("./db");

db.exec(`
INSERT OR IGNORE INTO languages (code,name)
VALUES
('ar','Arabic'),
('en','English'),
('fr','French'),
('es','Spanish');
`);

console.log("Languages:", db.prepare("SELECT COUNT(*) c FROM languages").get().c);