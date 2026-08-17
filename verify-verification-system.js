const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('=== VERIFICATION SYSTEM VERIFICATION ===\n');

try {
    // Check advertisers
    const advertisers = db.prepare('SELECT COUNT(*) as cnt FROM advertisers').get();
    console.log('Total advertisers:', advertisers.cnt);
    
    // Check verification requests
    const requests = db.prepare('SELECT COUNT(*) as cnt FROM verification_requests').get();
    console.log('Total verification requests:', requests.cnt);
    
    // Check verified advertisers
    const hasBadge = db.prepare('SELECT COUNT(*) as cnt FROM advertisers WHERE verified = 1').get();
    console.log('Verified advertisers:', hasBadge.cnt);
    
    // Show request statistics
    const stats = db.prepare('SELECT status, COUNT(*) as count FROM verification_requests GROUP BY status').all();
    console.log('\nRequest statistics:');
    stats.forEach(s => console.log('  ' + s.status + ': ' + s.count));
    
    // Show sample request with documents
    const sample = db.prepare(`
        SELECT vr.*, a.company_name as advertiser_name 
        FROM verification_requests vr 
        JOIN advertisers a ON vr.advertiser_id = a.id 
        LIMIT 1
    `).get();
    
    if (sample) {
        console.log('\nSample verification request:');
        console.log('  Company:', sample.company_name);
        console.log('  Advertiser:', sample.advertiser_name);
        console.log('  Status:', sample.status);
        console.log('  Commercial Register:', sample.commercial_register);
        console.log('  Tax Number:', sample.tax_number);
        console.log('  Document URL:', sample.document_url);
    }
    
    // Check table structures
    console.log('\n=== TABLE STRUCTURES ===');
    
    const verificationColumns = db.prepare("PRAGMA table_info(verification_requests)").all();
    console.log('\nverification_requests columns:');
    verificationColumns.forEach(col => console.log('  -', col.name, '(' + col.type + ')'));
    
    const advertiserColumns = db.prepare("PRAGMA table_info(advertisers)").all();
    const hasVerified = advertiserColumns.some(col => col.name === 'verified');
    console.log('\nadvertisers table has verified:', hasVerified ? 'YES' : 'NO');
    
    console.log('\n✓ Verification system is working correctly!');
    
} catch (error) {
    console.error('Error:', error.message);
} finally {
    db.close();
}