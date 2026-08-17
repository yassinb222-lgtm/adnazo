const { db } = require("./db");

db.exec(`
INSERT OR REPLACE INTO currencies (code,name,symbol,exchange_rate)
VALUES
('MAD','Moroccan Dirham','DH',1),
('USD','US Dollar','$',0.10),
('EUR','Euro','€',0.09),
('GBP','British Pound','£',0.08),
('SAR','Saudi Riyal','SAR',0.38),
('AED','UAE Dirham','AED',0.37);
`);

console.log("Currencies:", db.prepare("SELECT COUNT(*) c FROM currencies").get().c);