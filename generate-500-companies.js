const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Generating 500 companies...');

const countries = ['Morocco', 'Spain', 'France', 'Belgium', 'Netherlands'];
const categories = ['Technology', 'Fashion', 'Food', 'Travel', 'Finance', 'Healthcare', 'Education', 'Real Estate', 'Automotive'];

const companyPrefixes = [
    'Global', 'Smart', 'Pro', 'Elite', 'Prime', 'Advanced', 'Modern', 'Digital', 'Innovative', 'Premium',
    'Express', 'Quick', 'Fast', 'Rapid', 'Swift', 'Dynamic', 'Active', 'Vibrant', 'Energetic', 'Powerful'
];

const companySuffixes = {
    'Technology': ['Tech', 'Solutions', 'Systems', 'Digital', 'Innovations', 'Labs', 'Tech', 'Software', 'IT', 'Computing'],
    'Fashion': ['Fashion', 'Style', 'Wear', 'Apparel', 'Clothing', 'Designs', 'Boutique', 'Garments', 'Textiles', 'Fashion'],
    'Food': ['Foods', 'Cuisine', 'Gourmet', 'Kitchen', 'Dining', 'Catering', 'Provisions', 'Delights', 'Taste', 'Flavors'],
    'Travel': ['Travel', 'Tours', 'Voyages', 'Journeys', 'Adventures', 'Explorer', 'Wanderlust', 'Trips', 'Excursions', 'Getaways'],
    'Finance': ['Finance', 'Capital', 'Investments', 'Wealth', 'Assets', 'Funds', 'Banking', 'Advisory', 'Partners', 'Group'],
    'Healthcare': ['Health', 'Medical', 'Care', 'Wellness', 'Therapy', 'Diagnostics', 'Pharma', 'Biotech', 'Clinics', 'Hospitals'],
    'Education': ['Education', 'Learning', 'Academy', 'Institute', 'Training', 'Studies', 'Knowledge', 'Skills', 'Tutoring', 'Courses'],
    'Real Estate': ['Properties', 'Realty', 'Estates', 'Homes', 'Builders', 'Developments', 'Properties', 'Housing', 'Construction', 'Living'],
    'Automotive': ['Auto', 'Motors', 'Vehicles', 'Cars', 'Drives', 'Transport', 'Mobility', 'Automotive', 'Garage', 'Works']
};

const cities = {
    'Morocco': ['Casablanca', 'Rabat', 'Marrakech', 'Tangier', 'Fez', 'Agadir', 'Meknes', 'Oujda'],
    'Spain': ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao', 'Malaga', 'Zaragoza', 'Murcia'],
    'France': ['Paris', 'Lyon', 'Marseille', 'Toulouse', 'Nice', 'Nantes', 'Strasbourg', 'Bordeaux'],
    'Belgium': ['Brussels', 'Antwerp', 'Ghent', 'Bruges', 'Leuven', 'Liege', 'Namur', 'Bruxelles'],
    'Netherlands': ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven', 'Groningen', 'Tilburg', 'Almere']
};

const domains = {
    'Morocco': 'ma',
    'Spain': 'es',
    'France': 'fr',
    'Belgium': 'be',
    'Netherlands': 'nl'
};

try {
    // Clear existing advertisers (except id=1 which is our demo)
    const deleteStmt = db.prepare('DELETE FROM advertisers WHERE id > 1');
    const deleteResult = deleteStmt.run();
    console.log(`Cleared ${deleteResult.changes} existing advertisers\n`);

    const insert = db.prepare(`
        INSERT INTO advertisers (
            company_name, email, password, phone, website, 
            country, city, description, verified, reputation_score
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let insertedCount = 0;
    const batchSize = 50;

    for (let i = 2; i <= 501; i++) {
        const country = countries[Math.floor(Math.random() * countries.length)];
        const category = categories[Math.floor(Math.random() * categories.length)];
        const city = cities[country][Math.floor(Math.random() * cities[country].length)];
        const prefix = companyPrefixes[Math.floor(Math.random() * companyPrefixes.length)];
        const suffix = companySuffixes[category][Math.floor(Math.random() * companySuffixes[category].length)];
        const companyName = `${prefix} ${suffix} ${i}`;
        
        const domain = domains[country];
        const email = `contact${i}@${companyName.toLowerCase().replace(/\s+/g, '')}.${domain}`;
        const password = 'password123';
        const phone = `+${country === 'Morocco' ? '212' : country === 'Spain' ? '34' : country === 'France' ? '33' : country === 'Belgium' ? '32' : '31'}${Math.floor(Math.random() * 900000000 + 100000000)}`;
        const website = `https://www.${companyName.toLowerCase().replace(/\s+/g, '')}.${domain}`;
        
        const descriptions = [
            `Leading ${category.toLowerCase()} company based in ${city}, ${country}. We deliver innovative solutions and exceptional services to clients worldwide.`,
            `Professional ${category.toLowerCase()} services provider in ${city}. Trusted by hundreds of clients for quality and reliability.`,
            `Your trusted partner for ${category.toLowerCase()} solutions. Operating from ${city}, ${country} with a global reach.`,
            `Innovative ${category.toLowerCase()} company specializing in cutting-edge solutions. Headquartered in ${city}, ${country}.`,
            `Premium ${category.toLowerCase()} services from ${city}, ${country}. Excellence in every project we undertake.`
        ];
        const description = descriptions[Math.floor(Math.random() * descriptions.length)];
        
        const verified = Math.random() > 0.3 ? 1 : 0;
        const reputationScore = Math.floor(Math.random() * 5000);

        try {
            insert.run(
                companyName,
                email,
                password,
                phone,
                website,
                country,
                city,
                description,
                verified,
                reputationScore
            );
            insertedCount++;

            if (insertedCount % batchSize === 0) {
                console.log(`  Inserted ${insertedCount} companies...`);
            }
        } catch (error) {
            console.error(`Error inserting company ${i}:`, error.message);
        }
    }

    console.log(`\n✓ Successfully generated ${insertedCount} companies`);

    // Show statistics by country
    const countryStats = db.prepare(`
        SELECT country, COUNT(*) as count, 
               SUM(verified) as verified_count,
               AVG(reputation_score) as avg_score
        FROM advertisers 
        WHERE id > 1
        GROUP BY country
        ORDER BY count DESC
    `).all();

    console.log('\nCompanies by Country:');
    countryStats.forEach(stat => {
        console.log(`  ${stat.country}: ${stat.count} companies (${stat.verified_count} verified, avg score: ${Math.round(stat.avg_score)})`);
    });

    // Show statistics by category (we'll infer from company names)
    console.log('\nSample Companies:');
    const samples = db.prepare(`
        SELECT id, company_name, country, city, verified, reputation_score
        FROM advertisers 
        WHERE id > 1
        ORDER BY RANDOM()
        LIMIT 10
    `).all();

    samples.forEach((company, index) => {
        console.log(`\n  ${index + 1}. ${company.company_name}`);
        console.log(`     Location: ${company.city}, ${company.country}`);
        console.log(`     Verified: ${company.verified ? 'YES' : 'NO'}`);
        console.log(`     Reputation Score: ${company.reputation_score}`);
    });

} catch (error) {
    console.error('Error generating companies:', error);
} finally {
    db.close();
}