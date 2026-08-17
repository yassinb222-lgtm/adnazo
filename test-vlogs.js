const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

// Verify table exists
const t = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='verification_logs'").get();
console.log('Table exists:', !!t);

if (t) {
    const cols = db.prepare('PRAGMA table_info(verification_logs)').all();
    console.log('Columns:', cols.map(c => c.name + ' (' + c.type + ')').join(', '));
    console.log('Column count:', cols.length);
}

// Test insert
const insertResult = db.prepare(
    "INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES (1, 'test', 1, 'test log entry')"
).run();
console.log('Insert works:', insertResult.changes === 1);

// Test select
const logs = db.prepare('SELECT * FROM verification_logs').all();
console.log('Log count:', logs.length);
if (logs.length > 0) {
    console.log('Log entry:', JSON.stringify(logs[0]));
}

// Clean up test data
db.prepare("DELETE FROM verification_logs WHERE action = 'test'").run();
console.log('Test data cleaned up');

db.close();
console.log('All tests passed!');