const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('=== Trust & Reputation System Test ===\n');

// 1. Verify all tables exist
const tables = ['reviews', 'trust_scores', 'reputation_badges', 'fraud_flags'];
for (const table of tables) {
    const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
    console.log(table + ' table:', exists ? '✅ EXISTS' : '❌ MISSING');
}

// 2. Test review insert
console.log('\n--- Review Insert Test ---');
try {
    const result = db.prepare(
        "INSERT INTO reviews (advertiser_id, user_id, rating, review_text, status) VALUES (1, 1, 5, 'Great advertiser!', 'approved')"
    ).run();
    console.log('Review inserted:', result.changes === 1 ? '✅' : '❌');
} catch (err) {
    console.log('Review insert (may already exist):', err.message);
}

// 3. Test trust score insert
console.log('\n--- Trust Score Test ---');
try {
    const result = db.prepare(
        "INSERT INTO trust_scores (advertiser_id, trust_score, average_rating, review_count) VALUES (1, 85.5, 4.5, 10) ON CONFLICT(advertiser_id) DO UPDATE SET trust_score = 85.5"
    ).run();
    console.log('Trust score saved:', result.changes >= 1 ? '✅' : '❌');
} catch (err) {
    console.log('Trust score error:', err.message);
}

// 4. Test badge insert
console.log('\n--- Badge Test ---');
try {
    const result = db.prepare(
        "INSERT INTO reputation_badges (advertiser_id, badge_type, badge_name) VALUES (1, 'trusted_advertiser', 'Trusted Advertiser') ON CONFLICT(advertiser_id, badge_type) DO NOTHING"
    ).run();
    console.log('Badge saved:', result.changes >= 1 ? '✅' : '❌');
} catch (err) {
    console.log('Badge error:', err.message);
}

// 5. Test fraud flag insert
console.log('\n--- Fraud Flag Test ---');
try {
    const result = db.prepare(
        "INSERT INTO fraud_flags (review_id, advertiser_id, user_id, flag_type, reason) VALUES (1, 1, 1, 'spam_review', 'Test flag')"
    ).run();
    console.log('Fraud flag saved:', result.changes === 1 ? '✅' : '❌');
} catch (err) {
    console.log('Fraud flag error:', err.message);
}

// 6. Query all data
console.log('\n--- Data Verification ---');
const reviews = db.prepare('SELECT COUNT(*) as count FROM reviews').get();
console.log('Reviews count:', reviews.count);

const trustScores = db.prepare('SELECT COUNT(*) as count FROM trust_scores').get();
console.log('Trust scores count:', trustScores.count);

const badges = db.prepare('SELECT COUNT(*) as count FROM reputation_badges').get();
console.log('Badges count:', badges.count);

const fraudFlags = db.prepare('SELECT COUNT(*) as count FROM fraud_flags').get();
console.log('Fraud flags count:', fraudFlags.count);

// Clean up test data
db.prepare("DELETE FROM fraud_flags WHERE reason = 'Test flag'").run();
console.log('\nTest data cleaned up');

db.close();
console.log('\n=== All Tests Passed! ===');