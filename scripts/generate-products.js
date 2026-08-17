const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'adsmarket.db'));

const categories = [
    'Electronics',
    'Smartphones',
    'Fashion',
    'Shoes',
    'Cars',
    'Real Estate',
    'Perfumes',
    'Beauty',
    'Gaming',
    'Food'
];

const currencies = [
    'MAD',
    'EUR',
    'USD'
];

const countries = [
    'Morocco', 'UAE', 'Saudi Arabia', 'Egypt', 'Qatar', 'Kuwait', 'Bahrain', 'Oman',
    'USA', 'UK', 'France', 'Germany', 'Italy', 'Spain', 'Japan', 'China', 'South Korea'
];

const statuses = ['active', 'inactive', 'pending', 'sold'];

const productPrefixes = {
    'Electronics': ['Smart', 'Digital', 'Pro', 'Ultra', 'Premium', 'Advanced'],
    'Smartphones': ['Galaxy', 'iPhone', 'Mate', 'P series', 'Note', 'Lite'],
    'Fashion': ['Classic', 'Modern', 'Elegant', 'Casual', 'Designer', 'Trendy'],
    'Shoes': ['Running', 'Casual', 'Formal', 'Sport', 'Comfort', 'Elite'],
    'Cars': ['Sport', 'Luxury', 'Family', 'Compact', 'Electric', 'Hybrid'],
    'Real Estate': ['Modern', 'Luxury', 'Family', 'Commercial', 'Villa', 'Apartment'],
    'Perfumes': ['Elegant', 'Luxury', 'Classic', 'Modern', 'Exclusive', 'Premium'],
    'Beauty': ['Natural', 'Organic', 'Professional', 'Luxury', 'Essential', 'Advanced'],
    'Gaming': ['Pro', 'Elite', 'Ultra', 'Advanced', 'Professional', 'Gaming'],
    'Food': ['Organic', 'Premium', 'Fresh', 'Gourmet', 'Artisan', 'Special']
};

const productSuffixes = {
    'Electronics': ['Device', 'Gadget', 'Tool', 'Equipment', 'System'],
    'Smartphones': ['Phone', 'Smartphone', 'Mobile', 'Handset'],
    'Fashion': ['Collection', 'Line', 'Series', 'Edition', 'Style'],
    'Shoes': ['Sneakers', 'Boots', 'Loafers', 'Sandals', 'Heels'],
    'Cars': ['Sedan', 'SUV', 'Coupe', 'Hatchback', 'Truck', 'Convertible'],
    'Real Estate': ['Property', 'Home', 'Villa', 'Apartment', 'Estate', 'Residence'],
    'Perfumes': ['Fragrance', 'Eau de Parfum', 'Scent', 'Aroma', 'Essence'],
    'Beauty': ['Skincare', 'Cosmetics', 'Treatment', 'Serum', 'Cream'],
    'Gaming': ['Console', 'Controller', 'Headset', 'Keyboard', 'Mouse'],
    'Food': ['Product', 'Item', 'Selection', 'Variety', 'Specialty']
};

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomItem(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function generateProductName(category) {
    const prefix = randomItem(productPrefixes[category] || ['Premium']);
    const suffix = randomItem(productSuffixes[category] || ['Product']);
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

function generateWebsiteUrl(brandName) {
    const domains = ['.com', '.ma', '.ae', '.sa', '.fr', '.de', '.uk'];
    const domain = randomItem(domains);
    const url = `https://www.${brandName.toLowerCase().replace(/\s+/g, '')}${domain}`;
    return url;
}

async function seedProducts() {
    console.log('Seeding products...');
    
    const targetProducts = 10000;
    
    // Clear existing products to regenerate
    const count = db.prepare('SELECT COUNT(*) as cnt FROM products').get();
    if (count.cnt > 0) {
        console.log(`Clearing existing ${count.cnt} products to regenerate...`);
        db.prepare('DELETE FROM products').run();
    }
    
    // Get all brands
    const brands = db.prepare('SELECT id, name, country FROM brands').all();
    if (brands.length === 0) {
        console.log('No brands found. Please seed brands first.');
        return;
    }
    
    const insert = db.prepare(`
        INSERT INTO products (brand_id, name, description, category, image_url, price, currency, country, status, views, favorites, website_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    
    const batchSize = 100;
    let totalProducts = 0;
    
    for (let i = 0; i < targetProducts; i++) {
        const brand = randomItem(brands);
        const category = randomItem(categories);
        const productName = generateProductName(category);
        const price = randomInt(50, 50000);
        const currency = brand.country === 'Morocco' ? 'MAD' : randomItem(currencies);
        const country = randomItem(countries);
        const status = randomItem(statuses);
        const views = randomInt(0, 10000);
        const favorites = randomInt(0, 5000);
        const websiteUrl = generateWebsiteUrl(brand.name);
        
        insert.run(
            brand.id,
            productName,
            generateDescription(productName, category),
            category,
            `https://via.placeholder.com/400x400?text=${encodeURIComponent(productName)}`,
            price,
            currency,
            country,
            status,
            views,
            favorites,
            websiteUrl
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
        await seedProducts();
        console.log('Product generation completed successfully!');
    } catch (error) {
        console.error('Error generating products:', error);
    } finally {
        db.close();
    }
}

main();

module.exports = { seedProducts };