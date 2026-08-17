const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Seeding company profile data...');

try {
    // Update the existing advertiser with profile data
    const update = db.prepare(`
        UPDATE advertisers 
        SET 
            description = ?,
            country = ?,
            city = ?,
            logo_url = ?,
            verified = 1,
            reputation_score = 1500
        WHERE id = 1
    `);
    
    const result = update.run(
        'Tech Solutions Inc is a leading technology company specializing in innovative software solutions and digital transformation services. We help businesses leverage cutting-edge technology to drive growth and efficiency.',
        'Morocco',
        'Casablanca',
        'https://via.placeholder.com/150x150.png/4CAF50/FFFFFF?text=TS'
    );
    
    if (result.changes > 0) {
        console.log('✓ Updated company profile for Demo Advertiser');
    } else {
        console.log('No advertiser found to update');
    }
    
    // Show the updated profile
    const company = db.prepare(`
        SELECT id, company_name, description, website, country, city,
               logo_url, verified, reputation_score
        FROM advertisers WHERE id = 1
    `).get();
    
    if (company) {
        console.log('\nCompany Profile:');
        console.log('  Name:', company.company_name);
        console.log('  Description:', company.description?.substring(0, 80) + '...');
        console.log('  Website:', company.website || 'N/A');
        console.log('  Country:', company.country);
        console.log('  City:', company.city);
        console.log('  Logo:', company.logo_url);
        console.log('  Verified:', company.verified ? 'YES' : 'NO');
        console.log('  Reputation Score:', company.reputation_score);
    }
    
    // Show products
    const products = db.prepare('SELECT id, name, price, currency, country FROM products WHERE brand_id = 1 LIMIT 5').all();
    console.log('\nProducts (' + products.length + ' shown):');
    products.forEach(p => console.log('  -', p.name, '(' + p.price + ' ' + p.currency + ')'));
    
    console.log('\n✓ Company profile data seeded successfully');
    
} catch (error) {
    console.error('Error seeding company profile data:', error);
} finally {
    db.close();
}
