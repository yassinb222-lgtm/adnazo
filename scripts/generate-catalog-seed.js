const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'adsmarket.db'));

// Brand name generators
const globalBrands = [
    'Apple', 'Samsung', 'Nike', 'Adidas', 'Sony', 'LG', 'Panasonic', 'Philips', 'Bosch', 'Siemens',
    'Dell', 'HP', 'Lenovo', 'Asus', 'Acer', 'Canon', 'Nikon', 'Fujifilm', 'Bose', 'JBL',
    'Microsoft', 'Google', 'Amazon', 'Tesla', 'BMW', 'Mercedes', 'Toyota', 'Honda', 'Ford', 'Chevrolet',
    'Coca-Cola', 'Pepsi', 'Nestle', 'Unilever', 'Procter', 'Gamble', 'Johnson', 'Pfizer', 'Roche', 'Novartis',
    'IKEA', 'H&M', 'Zara', 'Uniqlo', 'Gucci', 'Louis Vuitton', 'Chanel', 'Dior', 'Prada', 'Versace',
    'Starbucks', 'McDonald\'s', 'KFC', 'Subway', 'Pizza Hut', 'Domino\'s', 'Burger King', 'Taco Bell', 'Wendy\'s', 'Dunkin\'',
    'Marriott', 'Hilton', 'Hyatt', 'Sheraton', 'Holiday Inn', 'InterContinental', 'Radisson', 'Wyndham', 'Best Western', 'Accor',
    'Visa', 'Mastercard', 'PayPal', 'Stripe', 'Square', 'American Express', 'Discover', 'Capital One', 'JPMorgan', 'Bank of America'
];

const moroccanBrands = [
    'Marjane', 'Acima', 'Carrefour', 'BIM', 'Kitea', 'Electroplanet', 'Dari', 'Sidi Ali', 'Sidi Belyout', 'Beldi',
    'Lesieur', 'Candia', 'Sania', 'Tighmert', 'Ain Saiss', 'Oulmes', 'Bahia', 'Riad', 'Atlas',
    'Maroc Telecom', 'Orange Maroc', 'Inwi', 'Meditel', 'IAM', 'Wana', 'Al Omrane', 'Addoha', 'Wafa Assurance', 'RMA',
    'Royal Air Maroc', 'Air Arabia', 'RAM Express', 'Poste Maroc', 'ONCF', 'CTM', 'Supratours', 'Alsa', 'CityBus',
    'Attijariwafa Bank', 'BMCE Bank', 'Banque Populaire', 'Crédit du Maroc', 'Société Générale', 'CIH Bank', 'Wafa Bank', 'CDM', 'UBCI', 'BMCI'
];

const arabBrands = [
    'Almarai', 'Saudi Aramco', 'STC', 'Etisalat', 'Du', 'Ooredoo', 'Vodafone Arabia', 'Zain', 'Mobily', 'Lebara',
    'Emirates Airlines', 'Qatar Airways', 'Etihad Airways', 'Saudi Airlines', 'Gulf Air', 'Kuwait Airways', 'Royal Jordanian', 'Tunisair', 'Air Algérie', 'EgyptAir',
    'Al Futtaim', 'Al Tayer', 'Landmark Group', 'Lulu Group', 'Carrefour Arabia', 'HyperPanda', 'Sultan Center', 'CityCentre', 'Mall of Arabia', 'Dubai Mall',
    'ADNOC', 'QatarEnergy', 'SABIC', 'Ma\'aden', 'Qatar Petrochemical', 'Kuwait Petroleum', 'ADGAS', 'Dana Gas', 'Gulf Drilling', 'Noble Energy',
    'Arab Bank', 'QNB', 'NBK', 'Al Rajhi Bank', 'SABB', 'NCB', 'Emirates NBD', 'ADCB', 'DIB', 'Mashreq'
];

const categories = [
    'Electronics', 'Fashion', 'Home & Garden', 'Sports', 'Beauty', 'Automotive', 
    'Books', 'Toys', 'Food & Beverages', 'Health', 'Jewelry', 'Watches',
    'Mobile Phones', 'Laptops', 'Tablets', 'Cameras', 'Audio', 'Gaming',
    'Furniture', 'Appliances', 'Clothing', 'Shoes', 'Bags', 'Accessories'
];

const countries = [
    'Morocco', 'UAE', 'Saudi Arabia', 'Egypt', 'Qatar', 'Kuwait', 'Bahrain', 'Oman',
    'USA', 'UK', 'France', 'Germany', 'Italy', 'Spain', 'Japan', 'China', 'South Korea'
];

const currencies = ['MAD', 'USD', 'EUR', 'SAR', 'AED', 'QAR', 'KWD', 'EGP'];

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateProductName(category) {
    const prefixes = {
        'Electronics': ['Smart', 'Digital', 'Pro', 'Ultra', 'Premium', 'Advanced'],
        'Fashion': ['Classic', 'Modern', 'Elegant', 'Casual', 'Designer', 'Trendy'],
        'Mobile Phones': ['Galaxy', 'iPhone', 'Mate', 'P series', 'Note', 'Lite'],
        'Laptops': ['ThinkPad', 'Inspiron', 'Pavilion', 'ZenBook', 'Swift', 'IdeaPad'],
        'Clothing': ['Cotton', 'Silk', 'Wool', 'Linen', 'Polyester', 'Designer'],
        'Shoes': ['Running', 'Casual', 'Formal', 'Sport', 'Comfort', 'Elite']
    };
    
    const suffixes = {
        'Electronics': ['Device', 'Gadget', 'Tool', 'Equipment', 'System'],
        'Mobile Phones': ['Phone', 'Smartphone', 'Mobile', 'Handset'],
        'Laptops': ['Laptop', 'Notebook', 'Computer', 'PC'],
        'Clothing': ['Shirt', 'Dress', 'Jacket', 'Pants', 'Suit'],
        'Shoes': ['Sneakers', 'Boots', 'Loafers', 'Sandals', 'Heels']
    };
    
    const cat = category in prefixes ? category : 'Electronics';
    const prefix = randomItem(prefixes[cat] || ['Premium']);
    const suffix = randomItem(suffixes[cat] || ['Product']);
    
    return `${prefix} ${suffix} ${randomInt(100, 999)}`;
}

function generateDescription(productName, category) {
    const templates = [
        `High-quality ${category.toLowerCase()} product. ${productName} offers excellent performance and durability.`,
        `Premium ${category.toLowerCase()} featuring modern design and advanced technology. Perfect for everyday use.`,
        `Professional-grade ${category.toLowerCase()} with superior build quality and innovative features.`,
        `Best-selling ${category.toLowerCase()} trusted by thousands of customers worldwide.`,
        `Latest model ${productName} with enhanced features and improved performance.`
    ];
    return randomItem(templates);
}

async function seedBrands() {
    console.log('Seeding brands...');
    
    const targetBrands = 1000; // 500 global + 300 Moroccan + 200 Arab
    
    // Check if brands already exist
    const count = db.prepare('SELECT COUNT(*) as cnt FROM brands').get();
    if (count.cnt >= targetBrands) {
        console.log(`Brands already seeded (${count.cnt} brands exist)`);
        return;
    }
    
    // If partial data exists, clear it to re-seed
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} brands to re-seed...`);
        // Disable foreign key constraints temporarily
        db.pragma('foreign_keys = OFF');
        // Delete from all tables that reference brands
        db.prepare('DELETE FROM products').run();
        db.prepare('DELETE FROM brand_followers').run();
        db.prepare('DELETE FROM ads').run(); // ads table has brand_id foreign key
        db.prepare('DELETE FROM brands').run();
        // Re-enable foreign key constraints
        db.pragma('foreign_keys = ON');
    }
    
    const insert = db.prepare(`
        INSERT OR IGNORE INTO brands (name, logo_url, website_url, description, country, created_at)
        VALUES (?, ?, ?, ?, ?, datetime('now'))
    `);
    
    let totalBrands = 0;
    
    // Seed global brands (500)
    for (let i = 0; i < 500; i++) {
        const brandName = i < globalBrands.length ? globalBrands[i] : `Global Brand ${i + 1}`;
        insert.run(
            brandName,
            `https://via.placeholder.com/150x150?text=${encodeURIComponent(brandName)}`,
            `https://www.${brandName.toLowerCase().replace(/\s+/g, '')}.com`,
            `Leading global brand in various product categories`,
            randomItem(countries)
        );
        totalBrands++;
    }
    
    // Seed Moroccan brands (300)
    for (let i = 0; i < 300; i++) {
        const brandName = i < moroccanBrands.length ? moroccanBrands[i] : `Moroccan Brand ${i + 1}`;
        insert.run(
            brandName,
            `https://via.placeholder.com/150x150?text=${encodeURIComponent(brandName)}`,
            `https://www.${brandName.toLowerCase().replace(/\s+/g, '')}.ma`,
            `Premium Moroccan brand with local heritage`,
            'Morocco'
        );
        totalBrands++;
    }
    
    // Seed Arab brands (200)
    for (let i = 0; i < 200; i++) {
        const brandName = i < arabBrands.length ? arabBrands[i] : `Arab Brand ${i + 1}`;
        insert.run(
            brandName,
            `https://via.placeholder.com/150x150?text=${encodeURIComponent(brandName)}`,
            `https://www.${brandName.toLowerCase().replace(/\s+/g, '')}.com`,
            `Trusted Arab brand with regional presence`,
            randomItem(['UAE', 'Saudi Arabia', 'Egypt', 'Qatar', 'Kuwait'])
        );
        totalBrands++;
    }
    
    console.log(`Seeded ${totalBrands} brands successfully`);
}

async function seedProducts() {
    console.log('Seeding products...');
    
    const targetProducts = 10000;
    
    // Check if products already exist
    const count = db.prepare('SELECT COUNT(*) as cnt FROM products').get();
    if (count.cnt >= targetProducts) {
        console.log(`Products already seeded (${count.cnt} products exist)`);
        return;
    }
    
    // If partial data exists, clear it to re-seed
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} products to re-seed...`);
        db.prepare('DELETE FROM products').run();
    }
    
    // Get all brands
    const brands = db.prepare('SELECT id, country FROM brands').all();
    if (brands.length === 0) {
        console.log('No brands found. Please seed brands first.');
        return;
    }
    
    const insert = db.prepare(`
        INSERT INTO products (brand_id, name, description, category, image_url, price, currency, country, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    
    const batchSize = 1000;
    let totalProducts = 0;
    
    for (let i = 0; i < targetProducts; i++) {
        const brand = randomItem(brands);
        const category = randomItem(categories);
        const productName = generateProductName(category);
        const price = randomInt(50, 50000);
        const currency = brand.country === 'Morocco' ? 'MAD' : randomItem(currencies);
        
        insert.run(
            brand.id,
            productName,
            generateDescription(productName, category),
            category,
            `https://via.placeholder.com/400x400?text=${encodeURIComponent(productName)}`,
            price,
            currency,
            brand.country,
            'active'
        );
        
        totalProducts++;
        
        // Commit in batches
        if ((i + 1) % batchSize === 0) {
            console.log(`  Inserted ${i + 1}/${targetProducts} products...`);
        }
    }
    
    console.log(`Seeded ${totalProducts} products successfully`);
}

async function main() {
    try {
        await seedBrands();
        await seedProducts();
        console.log('Catalog seeding completed successfully!');
    } catch (error) {
        console.error('Error seeding catalog:', error);
    } finally {
        db.close();
    }
}

main();

module.exports = { seedBrands, seedProducts };