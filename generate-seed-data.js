const fs = require('fs');
const path = require('path');

// ===== Configuration =====
const COUNTRIES = ['Morocco', 'Spain', 'France', 'Belgium', 'Netherlands', 'Germany'];
const CITIES = {
  'Morocco': ['Nador', 'Oujda', 'Rabat', 'Casablanca', 'Tangier', 'Fes', 'Marrakech', 'Agadir', 'Tetouan', 'Hoceima'],
  'Spain': ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao'],
  'France': ['Paris', 'Marseille', 'Lyon', 'Lille', 'Bordeaux'],
  'Belgium': ['Brussels', 'Antwerp', 'Ghent', 'Bruges', 'Liege'],
  'Netherlands': ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven'],
  'Germany': ['Berlin', 'Munich', 'Frankfurt', 'Hamburg', 'Cologne']
};
const PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Snapchat', 'Pinterest', 'LinkedIn', 'X', 'Telegram', 'WhatsApp'];
const CATEGORIES = ['Electronics', 'Fashion', 'Gaming', 'Beauty', 'Vehicles', 'Home', 'Restaurants', 'Services', 'Education', 'Health', 'Sports', 'Travel', 'Kitchen', 'Books', 'Jewelry', 'Food', 'Beverages', 'Appliances', 'Furniture', 'Clothing'];
const STATUSES = ['active', 'active', 'active', 'active', 'active', 'active', 'active', 'paused', 'completed', 'pending_review'];
const AD_TYPES = ['Image Ad', 'Video Ad', 'Carousel Ad', 'Story Ad', 'Reel Ad', 'Sponsored Post', 'Banner Ad'];
const AD_OBJECTIVES = ['Brand Awareness', 'Traffic', 'Engagement', 'Lead Generation', 'Sales', 'Followers Growth', 'Video Views', 'Website Conversions'];
const GENDERS = ['Male', 'Female', 'All'];
const AGE_GROUPS = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

// Brand name components
const BRAND_PREFIXES = ['Atlas', 'Sahara', 'Medina', 'Rif', 'Maghreb', 'Casablanca', 'Marrakech', 'Tangier', 'Fes', 'Rabat', 'Agadir', 'Oujda', 'Nador', 'Tetouan', 'Hoceima', 'Essaouira', 'Chefchaouen', 'Ifrane', 'Meknes', 'Ouarzazate', 'Dakhla', 'Laayoune', 'Taza', 'Berkane', 'Alboran', 'Mediterranean', 'Atlantic', 'Andalus', 'Iberia', 'Gallic', 'Flemish', 'Dutch', 'Bavarian', 'Rhenish', 'Alpine', 'Pyrenees', 'Sierra', 'Costa', 'Riviera', 'Nordic', 'Baltic', 'Celtic', 'Viking', 'Gothic', 'Roman', 'Moorish', 'Berber', 'Amazigh', 'Tuareg', 'Zenith'];
const BRAND_SUFFIXES = ['Tech', 'Shop', 'Store', 'Market', 'Group', 'Corp', 'Industries', 'Solutions', 'Systems', 'Digital', 'Media', 'Labs', 'Works', 'Co', 'Brands', 'Enterprises', 'International', 'Global', 'Premium', 'Luxury', 'Express', 'Direct', 'Online', 'Net', 'World', 'Zone', 'Hub', 'Point', 'Center', 'House', 'Factory', 'Studio', 'Design', 'Fashion', 'Style', 'Trend', 'Vibe', 'Life', 'Care', 'Fresh', 'Pure', 'Prime', 'Elite', 'Nova', 'Vertex', 'Summit', 'Horizon', 'Frontier', 'Peak', 'Apex'];

// Product base names by category
const PRODUCTS_BY_CATEGORY = {
  'Electronics': ['Smartphone', 'Laptop', 'Tablet', 'Headphones', 'Speaker', 'Camera', 'TV', 'Smart Watch', 'Drone', 'Router', 'Monitor', 'Keyboard', 'Mouse', 'Power Bank', 'Charger', 'Earbuds', 'Soundbar', 'Projector', 'E-Reader', 'VR Headset'],
  'Fashion': ['Sneakers', 'Jacket', 'Dress', 'Shirt', 'Jeans', 'Handbag', 'Backpack', 'Sunglasses', 'Scarf', 'Hat', 'Belt', 'Watch', 'Suit', 'Blazer', 'Coat', 'Boots', 'Sandals', 'T-Shirt', 'Hoodie', 'Skirt'],
  'Gaming': ['Gaming Console', 'Video Game', 'Gaming Chair', 'Gaming Desk', 'Controller', 'Headset', 'Graphics Card', 'Capture Card', 'Streaming Mic', 'Webcam', 'Gaming Mouse', 'Gaming Keyboard', 'Monitor', 'VR Headset', 'Arcade Machine', 'Board Game', 'Puzzle', 'RC Car', 'Action Figure', 'LEGO Set'],
  'Beauty': ['Perfume', 'Skincare Set', 'Makeup Kit', 'Hair Dryer', 'Lipstick', 'Foundation', 'Mascara', 'Eyeshadow', 'Face Mask', 'Serum', 'Moisturizer', 'Sunscreen', 'Shampoo', 'Conditioner', 'Body Lotion', 'Nail Polish', 'Hair Straightener', 'Curling Iron', 'Electric Shaver', 'Facial Cleanser'],
  'Vehicles': ['Sedan Car', 'SUV', 'Motorcycle', 'Bicycle', 'Electric Scooter', 'Truck', 'Van', 'ATV', 'Jet Ski', 'Boat', 'Car Accessories', 'Tires', 'Car Battery', 'Dash Cam', 'Car Cover', 'Floor Mats', 'Seat Covers', 'Roof Rack', 'Bike Rack', 'Car Charger'],
  'Home': ['Sofa', 'Bed', 'Table', 'Chair', 'Lamp', 'Rug', 'Curtains', 'Pillow Set', 'Blanket', 'Towel Set', 'Mirror', 'Bookshelf', 'Wardrobe', 'Desk', 'Nightstand', 'Dresser', 'Ottoman', 'Coffee Table', 'Dining Set', 'Storage Bins'],
  'Restaurants': ['Dining Set', 'Tableware', 'Glassware', 'Cutlery Set', 'Napkins', 'Tablecloth', 'Menu Board', 'Restaurant Sign', 'Kitchen Hood', 'Grill', 'Pizza Oven', 'Espresso Machine', 'Commercial Fridge', 'Freezer', 'Dishwasher', 'Serving Cart', 'Bar Stool', 'Restaurant Table', 'Catering Equipment', 'Food Warmer'],
  'Services': ['Consulting Package', 'Cleaning Service', 'Repair Service', 'Delivery Service', 'Design Service', 'Marketing Package', 'Web Development', 'App Development', 'Photography Package', 'Video Production', 'Translation Service', 'Tutoring Package', 'Training Course', 'Maintenance Plan', 'Security Service', 'Logistics Service', 'Printing Service', 'Event Planning', 'Catering Service', 'IT Support'],
  'Education': ['Online Course', 'Textbook', 'Notebook Set', 'Pen Set', 'Desk Organizer', 'Whiteboard', 'Projector', 'Laptop', 'Tablet', 'Calculator', 'Dictionary', 'Encyclopedia', 'Flash Cards', 'Alphabet Cards', 'Math Set', 'Science Kit', 'Art Supplies', 'Music Lessons', 'Language Course', 'Coding Course'],
  'Health': ['Fitness Tracker', 'Treadmill', 'Dumbbell Set', 'Yoga Mat', 'Blood Pressure Monitor', 'Thermometer', 'Pulse Oximeter', 'First Aid Kit', 'Massage Gun', 'Foam Roller', 'Resistance Bands', 'Jump Rope', 'Kettlebell', 'Weight Bench', 'Protein Powder', 'Vitamins', 'Supplements', 'Sleep Aid', 'Pain Relief', 'Compression Socks'],
  'Sports': ['Football', 'Basketball', 'Tennis Racket', 'Golf Clubs', 'Swimming Goggles', 'Camping Tent', 'Sleeping Bag', 'Backpack', 'Hiking Boots', 'Climbing Gear', 'Kayak', 'Surfboard', 'Skateboard', 'Roller Skates', 'Ski Boots', 'Snowboard', 'Helmet', 'Knee Pads', 'Boxing Gloves', 'Punching Bag'],
  'Travel': ['Suitcase', 'Travel Bag', 'Passport Holder', 'Travel Pillow', 'Luggage Set', 'Travel Adapter', 'Power Bank', 'Camera', 'Binoculars', 'Travel Guide', 'Map', 'Compass', 'Travel Organizer', 'Packing Cubes', 'Toiletry Bag', 'Cosmetic Bag', 'Shoe Bag', 'Laundry Bag', 'Garment Bag', 'Travel Wallet'],
  'Kitchen': ['Coffee Maker', 'Blender', 'Microwave', 'Refrigerator', 'Washing Machine', 'Air Fryer', 'Slow Cooker', 'Pressure Cooker', 'Rice Cooker', 'Food Processor', 'Juicer', 'Espresso Machine', 'Toaster', 'Electric Kettle', 'Cookware Set', 'Knife Set', 'Cutting Board', 'Mixing Bowls', 'Baking Set', 'Food Storage'],
  'Books': ['Novel', 'Cookbook', 'Biography', 'History Book', 'Science Book', 'Art Book', 'Children Book', 'Poetry Collection', 'Self-Help Book', 'Business Book', 'Travel Guide', 'Dictionary', 'Encyclopedia', 'Atlas', 'Comic Book', 'Manga', 'Graphic Novel', 'Photo Album', 'Journal', 'Planner'],
  'Jewelry': ['Necklace', 'Bracelet', 'Earrings', 'Ring', 'Watch', 'Brooch', 'Anklet', 'Cufflinks', 'Tie Clip', 'Pendant', 'Charm', 'Bangle', 'Hairpin', 'Tiara', 'Crown', 'Scepter', 'Jewelry Box', 'Ring Box', 'Watch Box', 'Jewelry Stand'],
  'Food': ['Chocolate Box', 'Coffee Beans', 'Tea Set', 'Olive Oil', 'Honey', 'Spices Set', 'Cereal', 'Pasta', 'Rice', 'Canned Goods', 'Jam', 'Cheese', 'Sausage', 'Bread', 'Pastry', 'Cake', 'Cookies', 'Crackers', 'Chips', 'Nuts'],
  'Beverages': ['Wine', 'Beer', 'Whiskey', 'Vodka', 'Rum', 'Tequila', 'Gin', 'Cognac', 'Champagne', 'Sake', 'Coffee', 'Tea', 'Juice', 'Soda', 'Water', 'Energy Drink', 'Smoothie', 'Milkshake', 'Cocktail Mix', 'Syrup'],
  'Appliances': ['Air Conditioner', 'Heater', 'Fan', 'Vacuum Cleaner', 'Robot Vacuum', 'Iron', 'Steam Iron', 'Sewing Machine', 'Dishwasher', 'Oven', 'Stove', 'Range Hood', 'Water Heater', 'Space Heater', 'Ceiling Fan', 'Air Purifier', 'Humidifier', 'Dehumidifier', 'Smart Lock', 'Video Doorbell'],
  'Furniture': ['Sofa Set', 'Bed Frame', 'Mattress', 'Dining Table', 'Office Chair', 'Bookshelf', 'Wardrobe', 'Dresser', 'Nightstand', 'Coffee Table', 'TV Stand', 'Desk', 'Vanity', 'Bench', 'Stool', 'Bar Stool', 'Recliner', 'Chaise Lounge', 'Sectional', 'Futon'],
  'Clothing': ['T-Shirt', 'Polo Shirt', 'Dress Shirt', 'Jeans', 'Chinos', 'Shorts', 'Sweater', 'Cardigan', 'Hoodie', 'Jacket', 'Coat', 'Blazer', 'Suit', 'Dress', 'Skirt', 'Pants', 'Leggings', 'Socks', 'Underwear', 'Pajamas']
};

// Image URL patterns
const IMAGE_BASE = 'https://images.unsplash.com/photo-';
const IMAGE_IDS = [
  '1495020689067-958852a7765e', '1505740420928-5e560c06d30e', '1523275335684-37898b6baf30',
  '1542291026-7eec264c27ff', '1526170375885-4d8ecf77b99f', '1503602642458-232111445657',
  '1511707171634-5f897ff02aa9', '1523275335684-37898b6baf30', '1546868871-7041f2a55e12',
  '1526170375885-4d8ecf77b99f', '1505740420928-5e560c06d30e', '1523275335684-37898b6baf30',
  '1542291026-7eec264c27ff', '1503602642458-232111445657', '1511707171634-5f897ff02aa9',
  '1523275335684-37898b6baf30', '1546868871-7041f2a55e12', '1526170375885-4d8ecf77b99f',
  '1505740420928-5e560c06d30e', '1523275335684-37898b6baf30'
];

// Deterministic PRNG
function mulberry32(seed) {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pickWeighted = (arr, weights) => {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < arr.length; i++) {
    r -= weights[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
};

function escapeSql(str) {
  return String(str).replace(/'/g, "''");
}

// ===== Generate Brands =====
const brands = [];
const usedBrandNames = new Set();
for (let i = 0; i < 200; i++) {
  let name;
  do {
    name = `${pick(BRAND_PREFIXES)} ${pick(BRAND_SUFFIXES)}`;
  } while (usedBrandNames.has(name));
  usedBrandNames.add(name);
  const country = pick(COUNTRIES);
  const city = pick(CITIES[country]);
  brands.push({
    name,
    country,
    city,
    website: `https://www.${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
    description: `${name} is a leading provider of quality products and services based in ${city}, ${country}.`
  });
}

// ===== Generate Products =====
const products = [];
const usedProductNames = new Set();
for (let i = 0; i < 2000; i++) {
  const brand = brands[i % 200];
  const category = pick(Object.keys(PRODUCTS_BY_CATEGORY));
  const baseName = pick(PRODUCTS_BY_CATEGORY[category]);
  let name;
  do {
    const model = String.fromCharCode(65 + randInt(0, 25)) + randInt(100, 999);
    name = `${brand.name} ${baseName} ${model}`;
  } while (usedProductNames.has(name));
  usedProductNames.add(name);
  products.push({
    brand_id: i % 200 + 1,
    name,
    description: `Premium ${baseName.toLowerCase()} from ${brand.name}. High quality, durable, and designed for modern living.`,
    image_url: `${IMAGE_BASE}${pick(IMAGE_IDS)}?auto=format&fit=crop&w=800&q=80`,
    category
  });
}

// ===== Generate Ads =====
const ads = [];
for (let i = 0; i < 1000; i++) {
  const product = products[i % 2000];
  const brand = brands[product.brand_id - 1];
  const country = pick(COUNTRIES);
  const city = pick(CITIES[country]);
  const platform = pick(PLATFORMS);
  const category = product.category;
  const status = pickWeighted(STATUSES, [7, 1, 1, 1]);
  const views = randInt(100, 50000);
  const clicks = Math.floor(views * (0.01 + rand() * 0.05));
  const favorites = Math.floor(clicks * (0.1 + rand() * 0.3));
  const shares = Math.floor(favorites * (0.2 + rand() * 0.5));
  const adType = pick(AD_TYPES);
  const objective = pick(AD_OBJECTIVES);
  const gender = pick(GENDERS);
  const ageGroup = pick(AGE_GROUPS);
  const title = `${brand.name} ${product.name.split(' ').slice(-2).join(' ')} - ${adType}`;
  const description = `Discover the ${product.name} from ${brand.name}. ${product.description} Available in ${city}, ${country}. Order now!`;

  ads.push({
    advertiser_id: randInt(1, 10),
    product_name: product.name,
    title,
    description,
    image_url: product.image_url,
    country,
    city,
    category,
    brand: brand.name,
    brand_id: brand.id || product.brand_id,
    website_link: brand.website,
    platform,
    status,
    views,
    clicks,
    favorites,
    shares,
    is_archived: status === 'archived' ? 1 : 0,
    is_draft: status === 'draft' ? 1 : 0,
    gender_target: gender.toLowerCase(),
    language: 'arabic',
    ad_type: adType.toLowerCase().replace(/\s+/g, '_'),
    ad_objective: objective.toLowerCase().replace(/\s+/g, '_'),
    age_target: ageGroup
  });
}

// ===== Generate SQL =====
let sql = `-- Migration: seed_marketplace_data
-- Seeds 200 brands, 2000 products, and 1000 ads with realistic relationships
-- Uses INSERT OR IGNORE to prevent duplicates

`;

// Brands
sql += `-- ===== Seed Brands (200) =====\n`;
sql += `INSERT OR IGNORE INTO brands (name, logo_url, website_url, description, country) VALUES\n`;
const brandValues = brands.map((b, i) => {
  const logo = `https://ui-avatars.com/api/?name=${encodeURIComponent(b.name.split(' ')[0])}&background=${['1877F2','E4405F','000000','FF0000','FFFC00','BD081C','0A66C2','0088CC','25D366','FF6B6B'][i % 10]}&color=fff&size=128`;
  return `('${escapeSql(b.name)}', '${logo}', '${escapeSql(b.website)}', '${escapeSql(b.description)}', '${escapeSql(b.country)}')`;
});
sql += brandValues.join(',\n') + ';\n\n';

// Products
sql += `-- ===== Seed Products (2000) =====\n`;
sql += `INSERT OR IGNORE INTO products (brand_id, name, description, image_url, category) VALUES\n`;
const productValues = products.map((p) =>
  `(${p.brand_id}, '${escapeSql(p.name)}', '${escapeSql(p.description)}', '${escapeSql(p.image_url)}', '${escapeSql(p.category)}')`
);
sql += productValues.join(',\n') + ';\n\n';

// Ads
sql += `-- ===== Seed Ads (1000) =====\n`;
sql += `INSERT OR IGNORE INTO ads (
  advertiser_id, product_name, title, description, image_url, country, city,
  category, brand, brand_id, website_link, platform, status, views, clicks,
  favorites, shares, is_archived, is_draft, gender_target, language,
  ad_type, ad_objective, age_target
) VALUES\n`;
const adValues = ads.map((a) =>
  `(${a.advertiser_id}, '${escapeSql(a.product_name)}', '${escapeSql(a.title)}', '${escapeSql(a.description)}', '${escapeSql(a.image_url)}', '${escapeSql(a.country)}', '${escapeSql(a.city)}', '${escapeSql(a.category)}', '${escapeSql(a.brand)}', ${a.brand_id}, '${escapeSql(a.website_link)}', '${escapeSql(a.platform)}', '${escapeSql(a.status)}', ${a.views}, ${a.clicks}, ${a.favorites}, ${a.shares}, ${a.is_archived}, ${a.is_draft}, '${escapeSql(a.gender_target)}', '${escapeSql(a.language)}', '${escapeSql(a.ad_type)}', '${escapeSql(a.ad_objective)}', '${escapeSql(a.age_target)}')`
);
sql += adValues.join(',\n') + ';\n';

// Write file
const outputPath = path.join(__dirname, 'migrations', 'seed_marketplace_data.sql');
fs.writeFileSync(outputPath, sql, 'utf8');
console.log(`Generated ${outputPath}`);
console.log(`  Brands: ${brands.length}`);
console.log(`  Products: ${products.length}`);
console.log(`  Ads: ${ads.length}`);
console.log(`  File size: ${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB`);