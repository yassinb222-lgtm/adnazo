#!/usr/bin/env node
/**
 * Demo Data Generator
 * Generates 200 brands, 2000 products, and 1000 ads
 * with randomized country, city, platform, category, views, clicks, favorites
 * Saves directly to the database (adsmarket.db)
 *
 * Usage:
 *   node scripts/generate-demo-data.js           # Clean & regenerate
 *   node scripts/generate-demo-data.js --keep     # Add to existing data
 */

const path = require('path');
const Database = require('better-sqlite3');

// ── Connect to database ──────────────────────────────────────────────
const db = new Database(path.join(__dirname, '..', 'adsmarket.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const keepExisting = process.argv.includes('--keep');

// ── Helper functions ──────────────────────────────────────────────────
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[randInt(0, arr.length - 1)];
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── Data pools ────────────────────────────────────────────────────────
const COUNTRIES = ['Morocco', 'Spain', 'France', 'Belgium', 'Netherlands', 'Germany'];
const CITIES = {
  Morocco: ['Casablanca', 'Rabat', 'Marrakech', 'Fes', 'Tangier', 'Agadir', 'Tetouan', 'Oujda', 'Nador', 'Hoceima'],
  Spain: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao', 'Malaga'],
  France: ['Paris', 'Marseille', 'Lyon', 'Lille', 'Bordeaux', 'Toulouse'],
  Belgium: ['Brussels', 'Antwerp', 'Ghent', 'Bruges', 'Liege'],
  Netherlands: ['Amsterdam', 'Rotterdam', 'The Hague', 'Utrecht', 'Eindhoven'],
  Germany: ['Berlin', 'Munich', 'Frankfurt', 'Hamburg', 'Cologne', 'Stuttgart']
};

const CATEGORIES = [
  'Electronics', 'Smartphones', 'Computers', 'Gaming', 'Fashion', 'Shoes',
  'Beauty', 'Perfumes', 'Cars', 'Motorcycles', 'Real Estate', 'Travel',
  'Hotels', 'Restaurants', 'Food', 'Health', 'Fitness', 'Education',
  'Finance', 'Insurance', 'Books', 'Pets', 'Baby Products', 'Jewelry',
  'Home Furniture', 'Kitchen', 'Tools', 'Agriculture', 'Construction', 'Services'
];

const PLATFORMS = ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Snapchat', 'Pinterest', 'LinkedIn', 'X', 'Telegram', 'WhatsApp'];
const STATUSES = ['active', 'active', 'active', 'paused', 'completed', 'archived', 'pending_review'];

const BRAND_POOLS = {
  Electronics: ['NovaTech', 'PixelCore', 'VoltEdge', 'CircuitPro', 'Zenith Digital', 'HyperWave', 'Quantum Labs'],
  Smartphones: ['MobileOne', 'CellPrime', 'DroidX', 'NexPhone', 'TouchWave', 'SmartLink', 'Aura Mobile'],
  Computers: ['CompUtopia', 'ByteForge', 'LogicSystems', 'DataStream', 'CoreByte', 'MicroHaus', 'TechNova'],
  Gaming: ['Pixel Play', 'GameOn', 'Virtual Realm', 'Level Up', 'Arcade Kings', 'Neon Games', 'Quest World'],
  Fashion: ['Velvet Threads', 'Urban Chic', 'Moda Nova', 'Luxe Apparel', 'Trendy Wear', 'Elegance Studio', 'Style Avenue'],
  Shoes: ['StepRight', 'SoleMate', 'FootPrint', 'StridePro', 'WalkWise', 'ComfortStep', 'SneakerHead'],
  Beauty: ['Glow Beauty', 'Pure Radiance', 'Luxe Cosmetics', 'Bloom Beauty', 'Silk Skin', 'Aura Beauty', 'Radiant Glow'],
  Perfumes: ['Scentsation', 'AromaLux', 'Fragrance House', 'Essence Oils', 'Pure Scent', 'Maison Parfum', 'Oud Royale'],
  Cars: ['Atlas Motors', 'Velocity Auto', 'Summit Cars', 'Horizon Motors', 'Apex Automotive', 'Titan Motors', 'Vertex Vehicles'],
  Motorcycles: ['RiderPro', 'MotoZone', 'BikeWorld', 'SpeedCycles', 'TwoWheels', 'ChromeRider', 'V-Twin'],
  'Real Estate': ['Prime Estates', 'Skyline Properties', 'Haven Realty', 'Metro Homes', 'Elite Estates', 'Urban Nest', 'Golden Key Realty'],
  Travel: ['Wanderlust Travel', 'Explore Morocco', 'Sun & Sea Tours', 'Atlas Adventures', 'Medina Tours', 'Sahara Expeditions', 'Coastal Escapes'],
  Hotels: ['Grand Stay', 'Luxury Suites', 'Royal Inn', 'Comfort Lodge', 'Boutique Hotels', 'Palm Resort', 'CityView Hotel'],
  Restaurants: ['Saffron Kitchen', 'Medina Bites', 'Atlas Grill', 'Casa Del Sabor', 'Le Petit Chef', 'Golden Fork', 'Spice Route'],
  Food: ['FreshMart', 'Gourmet Select', 'TasteOfHome', 'Organic Valley', 'PantryPro', 'DeliciousEats', 'FarmToTable'],
  Health: ['Wellness Plus', 'HealthFirst', 'Pure Health', 'VitalCare', 'MediPro', 'LifeBalance', 'HealthHub'],
  Fitness: ['Peak Performance', 'Active Life', 'SportZone', 'Endurance Pro', 'FitNation', 'Athletic Edge', 'PowerPlay Sports'],
  Education: ['LearnSphere', 'EduPro', 'Knowledge Hub', 'Skill Academy', 'Bright Minds', 'Study Smart', 'Academy Plus'],
  Finance: ['CapitalTrust', 'WealthGuard', 'FinanceWise', 'InvestPro', 'MoneyMatters', 'SecureCapital', 'FutureFund'],
  Insurance: ['SafeGuard', 'ProtectPlus', 'InsureRight', 'ShieldCover', 'TrustInsure', 'PolicyPro', 'SecureLife'],
  Books: ['Page Turner', 'Ink & Paper', 'Story House', 'Literary Lane', 'Book Nook', 'Chapter One'],
  Pets: ['Pet Paradise', 'Furry Friends', 'Happy Paws', 'PetCare Plus', 'Animal House', 'Paw & Claw'],
  'Baby Products': ['Little Wonders', 'Baby Bliss', 'Tiny Tots', 'Cuddle Care', 'BabyNest', 'Little Steps'],
  Jewelry: ['Golden Touch', 'Silver Lining', 'Diamond House', 'Luxe Jewels', 'Precious Gems', 'Elegant Stones'],
  'Home Furniture': ['Cozy Living', 'Home Harmony', 'Nest & Bloom', 'Comfort Home', 'Hearth & Home', 'Serene Spaces'],
  Kitchen: ['ChefCentral', 'KitchenPro', 'CookMaster', 'GourmetKitchen', 'BakeWorld', 'UtensilPro'],
  Tools: ['ToolMaster', 'BuildRight', 'PowerTools', 'HardwarePro', 'ToolKit', 'ProWrench'],
  Agriculture: ['Green Harvest', 'AgriPro', 'Farm Fresh', 'Golden Fields', 'Harvest King', 'AgroTech'],
  Construction: ['IronWorks', 'Machinery Pro', 'Industrial Solutions', 'Heavy Duty', 'SteelCore', 'Factory Direct'],
  Services: ['ProServe', 'Expert Solutions', 'Prime Services', 'Reliable Help', 'Master Services', 'Swift Solutions']
};

const PRODUCT_TEMPLATES = {
  Electronics: ['Smart TV {n}', 'Home Theater {n}', 'Sound Bar {n}', 'Projector {n}', 'Streaming Device {n}', 'Smart Speaker {n}', 'Radio {n}', 'Drone {n}', 'Camera Drone {n}', 'Smart Display {n}'],
  Smartphones: ['Smartphone {n}', 'Phone Pro {n}', '5G Phone {n}', 'Budget Phone {n}', 'Flagship Phone {n}', 'Phablet {n}', 'Foldable Phone {n}', 'Gaming Phone {n}', 'Rugged Phone {n}', 'Mini Phone {n}'],
  Computers: ['Laptop {n}', 'Desktop PC {n}', 'Gaming PC {n}', 'All-in-One {n}', 'Mini PC {n}', 'Workstation {n}', 'Monitor {n}', 'Keyboard {n}', 'Mouse {n}', 'Webcam {n}'],
  Gaming: ['Action Game {n}', 'RPG Game {n}', 'Strategy Game {n}', 'Racing Game {n}', 'Puzzle Game {n}', 'VR Headset {n}', 'Gaming Mouse {n}', 'Mechanical Keyboard {n}', 'Gaming Chair {n}', 'Controller {n}'],
  Fashion: ['Men\'s Jacket {n}', 'Women\'s Dress {n}', 'T-Shirt {n}', 'Handbag {n}', 'Sunglasses {n}', 'Denim Jeans {n}', 'Formal Suit {n}', 'Scarf {n}', 'Watch {n}', 'Leather Belt {n}'],
  Shoes: ['Running Shoes {n}', 'Sneakers {n}', 'Boots {n}', 'Sandals {n}', 'Dress Shoes {n}', 'Loafers {n}', 'High Heels {n}', 'Slippers {n}', 'Football Boots {n}', 'Hiking Shoes {n}'],
  Beauty: ['Moisturizer {n}', 'Lipstick Set {n}', 'Face Serum {n}', 'Shampoo {n}', 'Makeup Kit {n}', 'Sunscreen {n}', 'Body Lotion {n}', 'Nail Polish {n}', 'Hair Mask {n}', 'Eye Cream {n}'],
  Perfumes: ['Eau de Parfum {n}', 'Cologne {n}', 'Body Mist {n}', 'Fragrance Set {n}', 'Oud Perfume {n}', 'Floral Scent {n}', 'Musk Perfume {n}', 'Citrus Fragrance {n}', 'Perfume Gift Set {n}', 'Rollerball {n}'],
  Cars: ['Sedan {n}', 'SUV {n}', 'Electric Car {n}', 'Pickup Truck {n}', 'Hybrid Car {n}', 'Sports Car {n}', 'Van {n}', 'Luxury Car {n}', 'Compact Car {n}', 'Convertible {n}'],
  Motorcycles: ['Sport Bike {n}', 'Cruiser {n}', 'Scooter {n}', 'Touring Bike {n}', 'Off-Road Bike {n}', 'Classic Bike {n}', 'Electric Scooter {n}', 'Naked Bike {n}', 'Adventure Bike {n}', 'Moped {n}'],
  'Real Estate': ['Apartment {n}', 'Villa {n}', 'Townhouse {n}', 'Office Space {n}', 'Retail Store {n}', 'Beach House {n}', 'City Loft {n}', 'Family Home {n}', 'Studio {n}', 'Penthouse {n}'],
  Travel: ['Desert Tour {n}', 'City Tour {n}', 'Beach Package {n}', 'Mountain Trek {n}', 'Cultural Tour {n}', 'Food Tour {n}', 'Adventure Trip {n}', 'Family Vacation {n}', 'Cruise Package {n}', 'Honeymoon Package {n}'],
  Hotels: ['Deluxe Room {n}', 'Suite {n}', 'Family Room {n}', 'Presidential Suite {n}', 'Boutique Stay {n}', 'Resort Package {n}', 'Spa Retreat {n}', 'Business Stay {n}', 'Weekend Getaway {n}', 'All-Inclusive Package {n}'],
  Restaurants: ['Signature Dish {n}', 'Family Meal {n}', 'Seafood Platter {n}', 'Grill Special {n}', 'Vegetarian Menu {n}', 'Dessert Collection {n}', 'Breakfast Set {n}', 'Lunch Special {n}', 'Catering Package {n}', 'Chef\'s Special {n}'],
  Food: ['Organic Box {n}', 'Snack Pack {n}', 'Beverage Set {n}', 'Gourmet Hamper {n}', 'Coffee Beans {n}', 'Tea Collection {n}', 'Chocolate Box {n}', 'Spice Set {n}', 'Cooking Oil {n}', 'Pasta Pack {n}'],
  Health: ['Vitamin Pack {n}', 'Medical Checkup {n}', 'Dental Care {n}', 'Therapy Session {n}', 'Health Supplement {n}', 'First Aid Kit {n}', 'Blood Pressure Monitor {n}', 'Massage Chair {n}', 'Sleep Aid {n}', 'Immunity Booster {n}'],
  Fitness: ['Yoga Mat {n}', 'Dumbbell Set {n}', 'Bicycle {n}', 'Tennis Racket {n}', 'Football {n}', 'Swimming Goggles {n}', 'Treadmill {n}', 'Camping Tent {n}', 'Fitness Tracker {n}', 'Kettlebell {n}'],
  Education: ['Online Course {n}', 'Language Class {n}', 'Coding Bootcamp {n}', 'Business Course {n}', 'Art Workshop {n}', 'Math Tutoring {n}', 'Music Lessons {n}', 'Exam Prep {n}', 'Professional Certificate {n}', 'Study Abroad Program {n}'],
  Finance: ['Investment Plan {n}', 'Savings Account {n}', 'Credit Card {n}', 'Loan Service {n}', 'Retirement Plan {n}', 'Trading Account {n}', 'Financial Advisory {n}', 'Wealth Management {n}', 'Budget Planner {n}', 'Tax Service {n}'],
  Insurance: ['Life Insurance {n}', 'Health Insurance {n}', 'Auto Insurance {n}', 'Home Insurance {n}', 'Travel Insurance {n}', 'Business Insurance {n}', 'Pet Insurance {n}', 'Dental Plan {n}', 'Vision Plan {n}', 'Liability Coverage {n}'],
  Books: ['Novel {n}', 'Cookbook {n}', 'Self-Help Book {n}', 'History Book {n}', 'Children\'s Book {n}', 'Biography {n}', 'Science Book {n}', 'Travel Guide {n}', 'Poetry Collection {n}', 'Business Book {n}'],
  Pets: ['Dog Food {n}', 'Cat Food {n}', 'Pet Bed {n}', 'Dog Leash {n}', 'Cat Tree {n}', 'Aquarium {n}', 'Pet Carrier {n}', 'Bird Cage {n}', 'Pet Toys {n}', 'Grooming Kit {n}'],
  'Baby Products': ['Baby Stroller {n}', 'Crib {n}', 'Baby Monitor {n}', 'Diaper Pack {n}', 'Baby Clothes Set {n}', 'Feeding Bottle {n}', 'Car Seat {n}', 'Baby Walker {n}', 'Toys Set {n}', 'Baby Bath Set {n}'],
  Jewelry: ['Gold Necklace {n}', 'Diamond Ring {n}', 'Silver Bracelet {n}', 'Pearl Earrings {n}', 'Wedding Ring {n}', 'Gold Watch {n}', 'Gemstone Pendant {n}', 'Silver Chain {n}', 'Engagement Ring {n}', 'Crystal Brooch {n}'],
  'Home Furniture': ['Sofa Set {n}', 'Dining Table {n}', 'Bed Frame {n}', 'Bookshelf {n}', 'Coffee Table {n}', 'Wardrobe {n}', 'Office Desk {n}', 'Armchair {n}', 'Nightstand {n}', 'TV Stand {n}'],
  Kitchen: ['Cookware Set {n}', 'Blender {n}', 'Coffee Maker {n}', 'Toaster {n}', 'Mixer {n}', 'Cutlery Set {n}', 'Dinnerware {n}', 'Air Fryer {n}', 'Pressure Cooker {n}', 'Knife Set {n}'],
  Tools: ['Drill {n}', 'Saw {n}', 'Hammer {n}', 'Wrench Set {n}', 'Screwdriver Set {n}', 'Tool Box {n}', 'Angle Grinder {n}', 'Sander {n}', 'Welder {n}', 'Measuring Tape {n}'],
  Agriculture: ['Wheat Seeds {n}', 'Fertilizer {n}', 'Irrigation System {n}', 'Tractor {n}', 'Greenhouse Kit {n}', 'Pesticide {n}', 'Harvesting Tool {n}', 'Soil Test Kit {n}', 'Drip Irrigation {n}', 'Seed Pack {n}'],
  Construction: ['Generator {n}', 'Compressor {n}', 'Conveyor Belt {n}', 'Welding Machine {n}', 'Forklift {n}', 'CNC Machine {n}', 'Industrial Pump {n}', 'Safety Equipment {n}', 'Packaging Machine {n}', 'Hydraulic Press {n}'],
  Services: ['Consulting Package {n}', 'Cleaning Service {n}', 'Repair Service {n}', 'Design Service {n}', 'Marketing Package {n}', 'Photography Session {n}', 'Tutoring Package {n}', 'Maintenance Plan {n}', 'Delivery Service {n}', 'Security Service {n}']
};

const PRODUCT_DESCRIPTIONS = [
  'Premium quality product from {brand}, designed for modern living.',
  'Discover the excellence of {brand} with this exceptional {product}.',
  'Experience unmatched quality with this {product} by {brand}.',
  'A must-have {product} from {brand}, crafted with precision and care.',
  '{brand} presents this outstanding {product} for discerning customers.',
  'Elevate your lifestyle with this premium {product} from {brand}.',
  'The perfect {product} for your needs, brought to you by {brand}.',
  'Innovative design meets functionality in this {product} by {brand}.',
  'Trusted quality from {brand} - this {product} delivers on every promise.',
  'A top-rated {product} from {brand}, loved by customers across {country}.'
];

const AD_TITLES = [
  'Discover {product} by {brand}',
  'Exclusive Offer: {product}',
  '{brand} presents {product}',
  'Limited Time: {product} Deal',
  'New Arrival: {product}',
  'Best Seller: {product} by {brand}',
  'Special Promotion on {product}',
  '{product} - Now Available',
  'Upgrade with {product}',
  'Don\'t Miss: {product} by {brand}',
  'Featured: {product}',
  'Hot Deal: {product}',
  '{brand} Collection: {product}',
  'Premium {product} - Limited Stock',
  'Why You Need {product} Today'
];

const AD_DESCRIPTIONS = [
  'Discover the amazing {product} from {brand}. Available now in {city}, {country}. Order today!',
  'Looking for quality? {brand} brings you the best {product} in {city}. Visit our website for more details.',
  'Special offer on {product} by {brand} in {city}. Limited time only - don\'t miss out!',
  'Experience premium quality with {product} from {brand}. Now available across {country}.',
  'The {product} you\'ve been waiting for is here! {brand} delivers excellence in {city}.',
  'Join thousands of satisfied customers. Get your {product} from {brand} today in {city}.',
  'Exclusive {product} deal from {brand}. Available in {city} and across {country}.',
  'Upgrade your life with {product} by {brand}. Visit us in {city} or shop online.',
  'Best prices on {product} from {brand} in {city}. Quality guaranteed, satisfaction assured.',
  'New season, new {product}! {brand} presents the latest collection in {city}, {country}.'
];

const WEBSITE_TEMPLATES = [
  'https://{slug}.com',
  'https://www.{slug}.com',
  'https://{slug}.shop',
  'https://{slug}.store',
  'https://shop.{slug}.com',
  'https://{slug}.ma',
  'https://{slug}.es',
  'https://{slug}.fr'
];

// ── Main generation function ─────────────────────────────────────────
function generateDemoData() {
  console.log('🚀 Demo Data Generator');
  console.log('   Database: adsmarket.db');
  console.log('   Mode: ' + (keepExisting ? 'Add to existing' : 'Clean & regenerate'));
  console.log('');

  // Check required tables exist
  const requiredTables = ['brands', 'products', 'ads', 'advertisers'];
  for (const table of requiredTables) {
    const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
    if (!exists) {
      console.error(`❌ Table '${table}' does not exist. Run migrations first.`);
      process.exit(1);
    }
  }
  console.log('✅ All required tables exist.');

  // Ensure default advertiser (id=1) exists
  db.prepare("INSERT OR IGNORE INTO advertisers (id, company_name, email, password, phone, website) VALUES (1, 'Demo Advertiser', 'demo@marketplace.com', 'demo12345', '+212600000000', 'https://marketplace.com')").run();
  console.log('✅ Default advertiser ensured (id=1).');

  // ── Clean existing data (unless --keep) ───────────────────────────
  if (!keepExisting) {
    console.log('\n🧹 Cleaning existing demo data...');
    const cleanTx = db.transaction(() => {
      db.exec('DELETE FROM ads');
      db.exec('DELETE FROM products');
      db.exec('DELETE FROM brand_followers');
      db.exec('DELETE FROM brands');
    });
    cleanTx();
    console.log('   ✅ Cleared ads, products, brand_followers, brands.');
  }

  // ── Generate & insert brands (200) ────────────────────────────────
  console.log('\n📦 Generating 200 brands...');
  const brands = [];
  for (const category of CATEGORIES) {
    const pool = BRAND_POOLS[category];
    for (const name of pool) {
      const country = pick(COUNTRIES);
      const slug = slugify(name);
      brands.push({
        name,
        logo_url: 'https://placehold.co/200x200/1a1a2e/e94560?text=' + encodeURIComponent(name[0]),
        website_url: pick(WEBSITE_TEMPLATES).replace('{slug}', slug),
        description: name + ' is a leading ' + category.toLowerCase() + ' brand operating in ' + country + ' and across Europe and North Africa.',
        country,
        category
      });
    }
  }

  const insertBrand = db.prepare('INSERT OR IGNORE INTO brands (name, logo_url, website_url, description, country) VALUES (@name, @logo_url, @website_url, @description, @country)');
  const insertBrandsTx = db.transaction((brands) => {
    for (const b of brands) insertBrand.run(b);
  });
  insertBrandsTx(brands);

  // Fetch actual brand IDs from DB (handles INSERT OR IGNORE correctly)
  const brandRows = db.prepare('SELECT id, name, country FROM brands ORDER BY id').all();
  const brandMap = new Map(brandRows.map(b => [b.name, b]));
  console.log(`   ✅ Inserted ${brandRows.length} brands into database.`);

  // ── Generate & insert products (2000) ─────────────────────────────
  console.log('\n📦 Generating 2000 products...');
  const products = [];
  for (const brand of brands) {
    const brandRow = brandMap.get(brand.name);
    if (!brandRow) continue;
    const templates = PRODUCT_TEMPLATES[brand.category];
    for (let i = 0; i < 10; i++) {
      const template = templates[i % templates.length];
      const name = template.replace('{n}', String(i + 1));
      products.push({
        brand_id: brandRow.id,
        name,
        description: pick(PRODUCT_DESCRIPTIONS)
          .replace('{brand}', brand.name)
          .replace('{product}', name)
          .replace('{country}', brand.country),
        image_url: 'https://picsum.photos/seed/' + slugify(brand.name) + '-' + i + '/800/600',
        category: brand.category
      });
    }
  }

  const insertProduct = db.prepare('INSERT INTO products (brand_id, name, description, image_url, category) VALUES (@brand_id, @name, @description, @image_url, @category)');
  const insertProductsTx = db.transaction((products) => {
    for (const p of products) insertProduct.run(p);
  });
  insertProductsTx(products);
  console.log(`   ✅ Inserted ${products.length} products into database.`);

  // Fetch product IDs for ad generation
  const productRows = db.prepare('SELECT id, brand_id, name, category FROM products ORDER BY id').all();

  // Build a map of brand_id -> brand info for quick lookup
  const brandInfoMap = new Map(brandRows.map(b => [b.id, b]));

  // ── Generate & insert ads (1000) ───────────────────────────────────
  console.log('\n📦 Generating 1000 ads...');
  const ads = [];
  for (let i = 0; i < 1000; i++) {
    const product = pick(productRows);
    const brand = brandInfoMap.get(product.brand_id);
    if (!brand) continue;

    const country = pick(COUNTRIES);
    const city = pick(CITIES[country]);
    const platform = pick(PLATFORMS);
    const status = pick(STATUSES);
    const views = randInt(100, 50000);
    const clicks = Math.floor(views * (0.01 + Math.random() * 0.09));
    const favorites = Math.floor(clicks * (0.05 + Math.random() * 0.2));
    const shares = Math.floor(favorites * (0.1 + Math.random() * 0.3));

    const title = pick(AD_TITLES)
      .replace('{product}', product.name)
      .replace('{brand}', brand.name);
    const description = pick(AD_DESCRIPTIONS)
      .replace('{product}', product.name)
      .replace('{brand}', brand.name)
      .replace('{city}', city)
      .replace('{country}', country);
    const slug = slugify(brand.name);
    const website_link = pick(WEBSITE_TEMPLATES).replace('{slug}', slug);
    const image_url = 'https://picsum.photos/seed/ad-' + (i + 1) + '/800/600';

    ads.push({
      title,
      description,
      image_url,
      country,
      city,
      category: product.category,
      platform,
      brand: brand.name,
      website_link,
      status,
      views,
      clicks,
      favorites,
      shares,
      brand_id: brand.id,
      product_name: product.name,
      advertiser_id: 1,
      is_draft: 0
    });
  }

  const insertAd = db.prepare(`INSERT INTO ads
    (title, description, image_url, country, city, category, platform, brand, website_link, status, views, clicks, favorites, shares, brand_id, product_name, advertiser_id, is_draft)
    VALUES
    (@title, @description, @image_url, @country, @city, @category, @platform, @brand, @website_link, @status, @views, @clicks, @favorites, @shares, @brand_id, @product_name, @advertiser_id, @is_draft)`);
  const insertAdsTx = db.transaction((ads) => {
    for (const a of ads) insertAd.run(a);
  });
  insertAdsTx(ads);
  console.log(`   ✅ Inserted ${ads.length} ads into database.`);

  // ── Verification ──────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(60));
  console.log('📊 VERIFICATION REPORT');
  console.log('═'.repeat(60));

  const brandCount = db.prepare('SELECT COUNT(*) as count FROM brands').get();
  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get();
  const adCount = db.prepare('SELECT COUNT(*) as count FROM ads').get();
  console.log(`  Brands:   ${brandCount.count}`);
  console.log(`  Products: ${productCount.count}`);
  console.log(`  Ads:      ${adCount.count}`);

  // Randomization verification
  console.log('\n── Randomization Check ──');
  const countryDist = db.prepare("SELECT country, COUNT(*) as cnt FROM ads GROUP BY country ORDER BY cnt DESC").all();
  console.log('  Countries in ads:');
  countryDist.forEach(c => console.log(`    ${c.country}: ${c.cnt}`));

  const platformDist = db.prepare("SELECT platform, COUNT(*) as cnt FROM ads GROUP BY platform ORDER BY cnt DESC").all();
  console.log('  Platforms in ads:');
  platformDist.forEach(p => console.log(`    ${p.platform}: ${p.cnt}`));

  const categoryDist = db.prepare("SELECT category, COUNT(*) as cnt FROM ads GROUP BY category ORDER BY cnt DESC LIMIT 10").all();
  console.log('  Top 10 categories in ads:');
  categoryDist.forEach(c => console.log(`    ${c.category}: ${c.cnt}`));

  const stats = db.prepare("SELECT MIN(views) as min_views, MAX(views) as max_views, AVG(views) as avg_views, MIN(clicks) as min_clicks, MAX(clicks) as max_clicks, AVG(clicks) as avg_clicks, MIN(favorites) as min_fav, MAX(favorites) as max_fav, AVG(favorites) as avg_fav FROM ads").get();
  console.log('  Views  — min: ' + stats.min_views + ', max: ' + stats.max_views + ', avg: ' + Math.round(stats.avg_views));
  console.log('  Clicks — min: ' + stats.min_clicks + ', max: ' + stats.max_clicks + ', avg: ' + Math.round(stats.avg_clicks));
  console.log('  Favs   — min: ' + stats.min_fav + ', max: ' + stats.max_fav + ', avg: ' + Math.round(stats.avg_fav));

  console.log('\n✅ Demo data generated and saved to database successfully!');
  console.log('═'.repeat(60));
}

generateDemoData();