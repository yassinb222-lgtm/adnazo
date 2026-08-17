const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Seeding verification data...');

try {
    // Get advertisers
    const advertisers = db.prepare('SELECT id, company_name FROM advertisers LIMIT 20').all();
    
    if (advertisers.length === 0) {
        console.log('No advertisers found. Please seed advertisers first.');
        return;
    }
    
    // Check if verification requests already exist
    const count = db.prepare('SELECT COUNT(*) as cnt FROM verification_requests').get();
    
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} verification requests to regenerate...`);
        db.prepare('DELETE FROM verification_requests').run();
    }
    
    const statuses = ['pending', 'approved', 'rejected'];
    
    const insertVerification = db.prepare(`
        INSERT INTO verification_requests (
            advertiser_id, company_name, commercial_register, tax_number,
            document_url, status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    
    let totalRequests = 0;
    
    advertisers.forEach((advertiser, index) => {
        if (index >= 15) return; // Limit to 15 verification requests
        
        const status = index < 5 ? 'approved' : (index < 10 ? 'pending' : 'rejected');
        const companyName = `Company ${advertiser.company_name}`;
        
        insertVerification.run(
            advertiser.id,
            companyName,
            `CR-${Math.floor(Math.random() * 1000000)}`,
            `TAX-${Math.floor(Math.random() * 1000000)}`,
            `https://storage.example.com/documents/${advertiser.id}/verification_docs.pdf`,
            status
        );
        
        totalRequests++;
        console.log(`  ✓ Created verification request for ${advertiser.company_name} - ${status}`);
    });
    
    console.log(`\n✓ Successfully seeded ${totalRequests} verification requests`);
    
    // Show statistics
    const stats = db.prepare(`
        SELECT status, COUNT(*) as count 
        FROM verification_requests 
        GROUP BY status
    `).all();
    
    console.log('\nVerification request statistics:');
    stats.forEach(stat => {
        console.log(`  - ${stat.status}: ${stat.count}`);
    });
    
    // Show sample data
    const sampleRequests = db.prepare(`
        SELECT vr.*, a.company_name as advertiser_name 
        FROM verification_requests vr 
        JOIN advertisers a ON vr.advertiser_id = a.id 
        LIMIT 3
    `).all();
    
    console.log('\nSample verification requests:');
    sampleRequests.forEach(req => {
        console.log(`\n  Company: ${req.company_name}`);
        console.log(`  Advertiser: ${req.advertiser_name}`);
        console.log(`  Status: ${req.status}`);
        console.log(`  Commercial Register: ${req.commercial_register}`);
        console.log(`  Tax Number: ${req.tax_number}`);
    });
    
} catch (error) {
    console.error('Error seeding verification data:', error);
} finally {
    db.close();
}