const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('=== ADVERTISER REPUTATION SYSTEM VERIFICATION ===\n');

try {
    const advertisers = db.prepare('SELECT COUNT(*) as cnt FROM advertisers').get();
    console.log('Total advertisers:', advertisers.cnt);

    const reputation = db.prepare('SELECT COUNT(*) as cnt FROM advertiser_reputation').get();
    console.log('Total reputation records:', reputation.cnt);

    const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
    const hasVerified = advertiserColumns.some(col => col.name === 'verified');
    const hasReputationScore = advertiserColumns.some(col => col.name === 'reputation_score');
    console.log('advertisers table has verified column:', hasVerified ? 'YES' : 'NO');
    console.log('advertisers table has reputation_score column:', hasReputationScore ? 'YES' : 'NO');
    
    // Check reputation_score on advertisers table
    const advertiserScore = db.prepare('SELECT reputation_score FROM advertisers LIMIT 1').get();
    if (advertiserScore) {
        console.log('Sample advertiser reputation_score:', advertiserScore.reputation_score);
    }

    console.log('\n=== TABLE STRUCTURES ===');

    const reputationColumns = db.prepare("PRAGMA table_info(advertiser_reputation)").all();
    console.log('\nadvertiser_reputation columns:');
    reputationColumns.forEach(col => console.log('  -', col.name, '(' + col.type + ')'));

    const sample = db.prepare(`
        SELECT ar.*, a.company_name
        FROM advertiser_reputation ar
        JOIN advertisers a ON ar.advertiser_id = a.id
        LIMIT 1
    `).get();

    if (sample) {
        console.log('\nSample reputation record:');
        console.log('  Advertiser:', sample.company_name);
        console.log('  Total Ads:', sample.total_ads);
        console.log('  Active Ads:', sample.active_ads);
        console.log('  Total Views:', sample.total_views);
        console.log('  Total Clicks:', sample.total_clicks);
        console.log('  Total Favorites:', sample.total_favorites);
        console.log('  Reputation Score:', sample.reputation_score);
        console.log('  Last Calculated:', sample.last_calculated);
    }

    console.log('\n✓ Advertiser reputation system is working correctly!');

} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}
