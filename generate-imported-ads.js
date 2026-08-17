const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Generating imported ads...');

const platforms = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'LinkedIn', 'Pinterest', 'Snapchat', 'X'];

// Load platform IDs from database
let platformIds = {};

const countries = [
    'Morocco', 'UAE', 'Saudi Arabia', 'Egypt', 'Qatar', 'Kuwait', 'Bahrain', 'Oman',
    'USA', 'UK', 'France', 'Germany', 'Italy', 'Spain', 'Japan', 'China', 'South Korea'
];

const cities = {
    'Morocco': ['Casablanca', 'Rabat', 'Marrakech', 'Fes', 'Tangier', 'Agadir', 'Meknes'],
    'UAE': ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah'],
    'Saudi Arabia': ['Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Dammam', 'Khobar'],
    'Egypt': ['Cairo', 'Alexandria', 'Giza', 'Luxor', 'Aswan'],
    'Qatar': ['Doha', 'Al Rayyan', 'Al Wakrah', 'Al Khor'],
    'Kuwait': ['Kuwait City', 'Hawalli', 'Farwaniya', 'Jahra'],
    'Bahrain': ['Manama', 'Riffa', 'Muharraq', 'Isa Town'],
    'Oman': ['Muscat', 'Salalah', 'Sohar', 'Nizwa'],
    'USA': ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Miami'],
    'UK': ['London', 'Manchester', 'Birmingham', 'Liverpool', 'Edinburgh'],
    'France': ['Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Toulouse'],
    'Germany': ['Berlin', 'Munich', 'Hamburg', 'Frankfurt', 'Cologne'],
    'Italy': ['Rome', 'Milan', 'Naples', 'Florence', 'Venice'],
    'Spain': ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao'],
    'Japan': ['Tokyo', 'Osaka', 'Kyoto', 'Yokohama', 'Nagoya'],
    'China': ['Beijing', 'Shanghai', 'Shenzhen', 'Guangzhou', 'Hangzhou'],
    'South Korea': ['Seoul', 'Busan', 'Incheon', 'Daegu', 'Daejeon']
};

const adTitles = [
    'Amazing Product Launch', 'Limited Time Offer', 'Exclusive Deal', 'New Arrival',
    'Best Seller', 'Premium Quality', 'Special Promotion', 'Flash Sale',
    'Innovative Solution', 'Top Rated Product', 'Customer Favorite', 'Trending Now'
];

const advertiserNames = [
    'TechCorp', 'FashionHub', 'HomeStyle', 'AutoWorld', 'BeautyPlus',
    'FoodDelight', 'SportsPro', 'GamingZone', 'RealEstate Pro', 'LuxuryBrands',
    'Digital Solutions', 'Global Traders', 'Smart Living', 'Elite Products', 'Prime Deals'
];

const statuses = ['active', 'inactive', 'pending'];

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateUrl(platform) {
    const domains = {
        'Facebook': 'facebook.com',
        'Instagram': 'instagram.com',
        'TikTok': 'tiktok.com',
        'YouTube': 'youtube.com',
        'LinkedIn': 'linkedin.com',
        'Pinterest': 'pinterest.com',
        'Snapchat': 'snapchat.com',
        'X': 'x.com'
    };
    const postId = randomInt(100000, 999999);
    return `https://www.${domains[platform]}/post/${postId}`;
}

// Load platform IDs from database
function loadPlatformIds() {
    const sources = db.prepare('SELECT id, name FROM ad_sources').all();
    sources.forEach(source => {
        platformIds[source.name] = source.id;
    });
    console.log('Loaded platform IDs:', platformIds);
}

try {
    const targetAds = 5000;
    
    // Load platform IDs
    loadPlatformIds();
    
    // Check if ads already exist
    const count = db.prepare('SELECT COUNT(*) as cnt FROM imported_ads').get();
    
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} imported ads to regenerate...`);
        db.prepare('DELETE FROM imported_ads').run();
    }
    
    const insert = db.prepare(`
        INSERT INTO imported_ads (source_id, source_platform, source_url, ad_title, ad_description, advertiser_name, country, city, status, import_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    
    const batchSize = 100;
    let totalAds = 0;
    
    for (let i = 0; i < targetAds; i++) {
        const platform = randomItem(platforms);
        const sourceId = platformIds[platform];
        const country = randomItem(countries);
        const city = randomItem(cities[country]);
        const advertiser = randomItem(advertiserNames);
        const title = randomItem(adTitles);
        
        const description = `Check out this amazing ${title.toLowerCase()} from ${advertiser}. ` +
            `Available now in ${city}, ${country}. ` +
            `Don't miss out on this incredible opportunity!`;
        
        insert.run(
            sourceId,
            platform,
            generateUrl(platform),
            title,
            description,
            advertiser,
            country,
            city,
            randomItem(statuses)
        );
        
        totalAds++;
        
        if ((i + 1) % batchSize === 0) {
            console.log(`  Inserted ${i + 1}/${targetAds} imported ads...`);
        }
    }
    
    console.log(`\n✓ Successfully generated ${totalAds} imported ads`);
    
    // Verify the data
    const adCount = db.prepare('SELECT COUNT(*) as cnt FROM imported_ads').get();
    console.log(`\nTotal imported ads in database: ${adCount.cnt}`);
    
    // Show sample data
    const sampleAds = db.prepare('SELECT * FROM imported_ads LIMIT 3').all();
    console.log('\nSample imported ads:');
    sampleAds.forEach(ad => {
        console.log(`\n  Platform: ${ad.source_platform}`);
        console.log(`  Title: ${ad.ad_title}`);
        console.log(`  Advertiser: ${ad.advertiser_name}`);
        console.log(`  Location: ${ad.city}, ${ad.country}`);
        console.log(`  Status: ${ad.status}`);
    });
    
} catch (error) {
    console.error('Error generating imported ads:', error);
} finally {
    db.close();
}