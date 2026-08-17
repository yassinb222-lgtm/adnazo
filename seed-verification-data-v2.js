const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Seeding verification data v2...');

try {
    // Get advertisers
    const advertisers = db.prepare('SELECT id, company_name FROM advertisers ORDER BY id LIMIT 15').all();

    if (advertisers.length === 0) {
        console.log('No advertisers found. Please run seed data first.');
        process.exit(0);
    }

    // Clear existing verification requests
    const count = db.prepare('SELECT COUNT(*) as cnt FROM verification_requests').get();
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} verification requests...`);
        db.prepare('DELETE FROM verification_requests').run();
    }

    const levels = ['basic', 'business', 'premium'];
    const statuses = ['pending', 'approved', 'rejected', 'documents_requested'];
    
    const insertVerification = db.prepare(`
        INSERT INTO verification_requests (
            advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number,
            company_certificate, document_url, documents, verification_level, status, admin_notes,
            rejection_reason, requested_documents, created_at
        ) VALUES (
            @advertiser_id, @company_name, @commercial_register, @tax_number, @national_id, @passport_number,
            @company_certificate, @document_url, @documents, @verification_level, @status, @admin_notes,
            @rejection_reason, @requested_documents, @created_at
        )
    `);

    let totalRequests = 0;

    advertisers.forEach((advertiser, index) => {
        const level = levels[index % 3];
        const status = statuses[index % 4];
        const documents = {
            commercial_register: `https://storage.example.com/docs/${advertiser.id}/commercial_register.pdf`,
            tax_certificate: `https://storage.example.com/docs/${advertiser.id}/tax_certificate.pdf`
        };
        if (level === 'premium') {
            documents.company_certificate = `https://storage.example.com/docs/${advertiser.id}/company_certificate.pdf`;
        }

        const adminNotes = status === 'approved' ? 'Documents verified successfully' : 
                          status === 'rejected' ? null :
                          status === 'documents_requested' ? 'Need additional verification' : null;
        
        const rejectionReason = status === 'rejected' ? 'Document quality too low. Please resubmit with clearer scans.' : null;
        const requestedDocuments = status === 'documents_requested' ? 'Please provide a valid national ID and updated commercial register' : null;

        const createdDate = new Date();
        createdDate.setDate(createdDate.getDate() - index);

        insertVerification.run({
            advertiser_id: advertiser.id,
            company_name: advertiser.company_name || `Company ${advertiser.id}`,
            commercial_register: `CR-${1000 + index}`,
            tax_number: `TAX-${100000 + index}`,
            national_id: `ID-${index}00000`,
            passport_number: index % 2 === 0 ? `P${index}00000` : null,
            company_certificate: level === 'premium' ? `https://storage.example.com/docs/${advertiser.id}/cert.pdf` : null,
            document_url: `https://storage.example.com/docs/${advertiser.id}/verification_docs.pdf`,
            documents: JSON.stringify(documents),
            verification_level: level,
            status: status,
            admin_notes: adminNotes,
            rejection_reason: rejectionReason,
            requested_documents: requestedDocuments,
            created_at: createdDate.toISOString()
        });

        // If approved, update advertiser as verified
        if (status === 'approved') {
            db.prepare('UPDATE advertisers SET verified = 1, verification_level = ?, verification_date = ? WHERE id = ?')
                .run(level, new Date().toISOString(), advertiser.id);
            
            // Mark some as verified brands
            if (index % 3 === 0) {
                db.prepare('UPDATE advertisers SET verified_brand = 1 WHERE id = ?').run(advertiser.id);
            }
        }

        totalRequests++;
        console.log(`  ✓ Created ${level}/${status} verification request for ${advertiser.company_name}`);
    });

    console.log(`\n✓ Successfully seeded ${totalRequests} verification requests`);

    // Show statistics
    const stats = db.prepare(`
        SELECT status, COUNT(*) as count
        FROM verification_requests
        GROUP BY status
    `).all();

    console.log('\nVerification request statistics:');
    stats.forEach(stat => console.log(`  ${stat.status}: ${stat.count}`));

    const levelStats = db.prepare(`
        SELECT verification_level, COUNT(*) as count
        FROM verification_requests
        GROUP BY verification_level
    `).all();

    console.log('\nVerification level statistics:');
    levelStats.forEach(stat => console.log(`  ${stat.verification_level}: ${stat.count}`));

    const verifiedCount = db.prepare('SELECT COUNT(*) as cnt FROM advertisers WHERE verified = 1').get();
    const brandCount = db.prepare('SELECT COUNT(*) as cnt FROM advertisers WHERE verified_brand = 1').get();
    console.log(`\nVerified advertisers: ${verifiedCount.cnt}`);
    console.log(`Verified brands: ${brandCount.cnt}`);

} catch (error) {
    console.error('Error seeding verification data:', error);
} finally {
    db.close();
}