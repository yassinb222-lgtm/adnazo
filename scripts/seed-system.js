/**
 * Adnazo Production Seed System
 * Generates massive realistic marketplace data
 * 
 * Usage:
 *   npm run seed          - Full production seed (default)
 *   npm run seed:small    - Small scale seed
 *   npm run seed:large    - Large scale seed
 */
const { faker } = require('@faker-js/faker');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ===== Configuration =====
const SCALES = {
    small: {
        users: 1000, advertisers: 500, stores: 500, brands: 500,
        products: 5000, ads: 10000, campaigns: 2000, orders: 20000,
        messages: 50000, reviews: 30000, notifications: 50000,
        favorites: 50000, analytics: 500000
    },
    default: {
        users: 20000, advertisers: 5000, stores: 5000, brands: 5000,
        products: 50000, ads: 100000, campaigns: 20000, orders: 200000,
        messages: 500000, reviews: 300000, notifications: 500000,
        favorites: 500000, analytics: 5000000
    },
    large: {
        users: 100000, advertisers: 25000, stores: 25000, brands: 25000,
        products: 250000, ads: 500000, campaigns: 100000, orders: 1000000,
        messages: 2500000, reviews: 1500000, notifications: 2500000,
        favorites: 2500000, analytics: 25000000
    }
};

const COUNTRIES = [
    { code: 'MA', name: 'Morocco', nameAr: 'المغرب', currency: 'MAD', phone: '+212', locale: 'fr_MA' },
    { code: 'FR', name: 'France', nameAr: 'فرنسا', currency: 'EUR', phone: '+33', locale: 'fr_FR' },
    { code: 'ES', name: 'Spain', nameAr: 'إسبانيا', currency: 'EUR', phone: '+34', locale: 'es_ES' },
    { code: 'AE', name: 'UAE', nameAr: 'الإمارات', currency: 'AED', phone: '+971', locale: 'ar_AE' },
    { code: 'SA', name: 'Saudi Arabia', nameAr: 'السعودية', currency: 'SAR', phone: '+966', locale: 'ar_SA' },
    { code: 'DZ', name: 'Algeria', nameAr: 'الجزائر', currency: 'DZD', phone: '+213', locale: 'fr_DZ' },
    { code: 'TN', name: 'Tunisia', nameAr: 'تونس', currency: 'TND', phone: '+216', locale: 'fr_TN' }
];

const CITIES = {
    MA: ['Casablanca', 'Rabat', 'Marrakech', 'Fez', 'Tangier', 'Agadir', 'Oujda', 'Meknes'],
    FR: ['Paris', 'Lyon', 'Marseille', 'Toulouse', 'Nice', 'Nantes', 'Strasbourg', 'Bordeaux'],
    ES: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Bilbao', 'Malaga', 'Zaragoza'],
    AE: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman'],
    SA: ['Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Dammam'],
    DZ: ['Algiers', 'Oran', 'Constantine', 'Annaba', 'Setif'],
    TN: ['Tunis', 'Sfax', 'Sousse', 'Kairouan']
};

const LANGUAGES = ['ar', 'fr', 'en'];
const CATEGORIES = ['Electronics', 'Fashion', 'Home', 'Beauty', 'Sports', 'Automotive', 'Real Estate', 'Services', 'Food', 'Health'];
const AD_TYPES = ['banner', 'video', 'native', 'search', 'social'];
const AD_OBJECTIVES = ['awareness', 'traffic', 'engagement', 'leads', 'sales'];
const STATUSES = ['active', 'pending', 'rejected', 'archived'];
const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
const REVIEW_STATUSES = ['pending', 'approved', 'rejected'];

// Arabic name pools
const ARABIC_FIRST_NAMES = ['محمد', 'أحمد', 'علي', 'عمر', 'خالد', 'يوسف', 'عبدالله', 'حسن', 'حسين', 'مصطفى', 'إبراهيم', 'سعيد', 'فاطمة', 'عائشة', 'خديجة', 'مريم', 'سارة', 'نور', 'ليلى', 'هند', 'أمل', 'سمية', 'زينب', 'رحمة', 'حليمة', 'فريدة', 'عزيزة', 'خديجة'];
const ARABIC_LAST_NAMES = ['العلوي', 'بناني', 'المراكشي', 'الدار البيضاوي', 'الرباطي', 'الفاسي', 'الطنجي', 'الجزائري', 'التونسي', 'السعودي', 'الإماراتي', 'الإسباني', 'الفرنسي', 'العمري', 'الخالدي', 'الزهراني', 'الغامدي', 'الرشيدي', 'المالكي', 'العتيبي', 'الشمري', 'القحطاني', 'الحربي', 'الدوسري', 'المطيري', 'السبيعي', 'العنزي', 'البقمي', 'الزهراني', 'الثقفي'];

// French name pools
const FRENCH_FIRST_NAMES = ['Jean', 'Pierre', 'Marie', 'Claire', 'Louis', 'Sophie', 'Antoine', 'Camille', 'Luc', 'Julie', 'Marc', 'Isabelle', 'Paul', 'Anne', 'Nicolas', 'Caroline', 'Julien', 'Céline', 'Laurent', 'Émilie', 'Thomas', 'Nathalie', 'Philippe', 'Valérie', 'François', 'Sandrine', 'Olivier', 'Hélène'];
const FRENCH_LAST_NAMES = ['Dubois', 'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefevre', 'Faure', 'André'];

// Spanish name pools
const SPANISH_FIRST_NAMES = ['José', 'Antonio', 'Manuel', 'Francisco', 'David', 'Juan', 'Javier', 'Carlos', 'Miguel', 'Rafael', 'Pedro', 'Ángel', 'Luis', 'Mario', 'Sergio', 'María', 'Carmen', 'Ana', 'Isabel', 'Marta', 'Lucía', 'Elena', 'Laura', 'Cristina', 'Sara', 'Paula', 'Rosa', 'Silvia', 'Teresa', 'Raquel'];
const SPANISH_LAST_NAMES = ['García', 'Martínez', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Fernández', 'Díaz', 'Moreno', 'Álvarez', 'Romero', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Ortega', 'Delgado', 'Castro', 'Suárez', 'Rubio', 'Marín', 'Sanz', 'Núñez'];

// Company name pools
const COMPANY_PREFIXES = ['Tech', 'Global', 'Digital', 'Smart', 'Premium', 'Royal', 'Golden', 'Modern', 'Elite', 'Prime', 'Metro', 'Urban', 'Atlas', 'Sahara', 'Mediterranean', 'Royal', 'Star', 'City', 'Mega', 'Ultra'];
const COMPANY_SUFFIXES = ['Group', 'Company', 'Corp', 'Solutions', 'Enterprise', 'International', 'Holdings', 'Systems', 'Networks', 'Partners', 'Industries', 'Ventures', 'Media', 'Marketing', 'Commerce', 'Trade', 'Logistics', 'Services'];

// Product name pools per category
const PRODUCTS_BY_CATEGORY = {
    'Electronics': ['Smartphone', 'Laptop', 'Tablet', 'Headphones', 'Smart Watch', 'Camera', 'Speaker', 'Monitor', 'Keyboard', 'Mouse', 'Router', 'Printer', 'TV', 'Console', 'Drone'],
    'Fashion': ['T-Shirt', 'Jeans', 'Dress', 'Jacket', 'Sneakers', 'Handbag', 'Scarf', 'Belt', 'Hat', 'Sunglasses', 'Suit', 'Dress Shirt', 'Skirt', 'Coat'],
    'Home': ['Sofa', 'Table', 'Chair', 'Lamp', 'Rug', 'Curtain', 'Cushion', 'Mirror', 'Bookshelf', 'Bed', 'Wardrobe', 'Desk', 'Ottoman'],
    'Beauty': ['Perfume', 'Cream', 'Lipstick', 'Shampoo', 'Serum', 'Mascara', 'Foundation', 'Nail Polish', 'Face Mask', 'Body Lotion'],
    'Sports': ['Football', 'Basketball', 'Tennis Racket', 'Running Shoes', 'Gym Bag', 'Yoga Mat', 'Bicycle', 'Dumbbell', 'Treadmill', 'Swimsuit'],
    'Automotive': ['Car', 'Motorcycle', 'Tires', 'Battery', 'Oil', 'Seat Cover', 'Floor Mat', 'GPS', 'Dash Cam', 'Headlights'],
    'Real Estate': ['Apartment', 'Villa', 'Office', 'Shop', 'Land', 'Penthouse', 'Studio', 'Warehouse'],
    'Services': ['Consulting', 'Cleaning', 'Repair', 'Delivery', 'Design', 'Marketing', 'Photography', 'Tutoring', 'Maintenance', 'Translation'],
    'Food': ['Olive Oil', 'Honey', 'Couscous', 'Tajine', 'Coffee', 'Tea', 'Cheese', 'Bakery', 'Dates', 'Spices'],
    'Health': ['Vitamins', 'Supplements', 'Essential Oil', 'First Aid Kit', 'Massage Gun', 'Blood Pressure Monitor', 'Thermometer', 'Fitness Tracker']
};

// ===== Seed Configuration =====
const mode = process.env.SEED_MODE || process.argv[2] || 'default';
const config = SCALES[mode] || SCALES.default;
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE) || 1000;
const OUTPUT_DIR = path.join(__dirname, 'seed-data');
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'adsmarket.db');

// ===== Database Connection (SQLite via better-sqlite3) =====
let db = null;
try {
    const Database = require('better-sqlite3');
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
    db.pragma('cache_size = -20000'); // 20MB cache
    db.pragma('temp_store = MEMORY');
    db.pragma('foreign_keys = ON');
} catch (e) {
    console.error('Failed to connect to database:', e.message);
    process.exit(1);
}

// ===== Seeded Random Generator (deterministic for reproducibility) =====
class SeededRandom {
    constructor(seed = 42) {
        this.seed = seed;
    }
    next() {
        this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
        return this.seed / 4294967296;
    }
    int(min, max) {
        return Math.floor(this.next() * (max - min + 1)) + min;
    }
    pick(arr) {
        return arr[this.int(0, arr.length - 1)];
    }
    chance(p) {
        return this.next() < p;
    }
    shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = this.int(0, i);
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }
}

const rng = new SeededRandom(42);

// ===== Bulk Insert System =====
class BulkInserter {
    constructor(table, columns, batchSize = BATCH_SIZE) {
        this.table = table;
        this.columns = columns;
        this.batchSize = batchSize;
        this.buffer = [];
        this.count = 0;
        this.stmt = null;
    }

    add(row) {
        this.buffer.push(row);
        this.count++;
        if (this.buffer.length >= this.batchSize) {
            this.flush();
        }
        return this.count;
    }

    flush() {
        if (this.buffer.length === 0) return;
        const placeholders = this.columns.map(() => '?').join(',');
        const sql = `INSERT OR IGNORE INTO ${this.table} (${this.columns.join(',')}) VALUES (${placeholders})`;
        if (!this.stmt) {
            this.stmt = db.prepare(sql);
        }
        const tx = db.transaction((rows) => {
            for (const row of rows) {
                this.stmt.run(row);
            }
        });
        tx(this.buffer);
        this.buffer = [];
    }

    finish() {
        this.flush();
        return this.count;
    }
}

// ===== Data Generators =====
function generateName(country, gender) {
    const locale = country.locale;
    if (locale.startsWith('ar')) {
        return `${rng.pick(ARABIC_FIRST_NAMES)} ${rng.pick(ARABIC_LAST_NAMES)}`;
    } else if (locale.startsWith('fr') || locale === 'fr_MA' || locale === 'fr_DZ' || locale === 'fr_TN') {
        return `${rng.pick(FRENCH_FIRST_NAMES)} ${rng.pick(FRENCH_LAST_NAMES)}`;
    } else if (locale.startsWith('es')) {
        return `${rng.pick(SPANISH_FIRST_NAMES)} ${rng.pick(SPANISH_LAST_NAMES)}`;
    }
    return faker.person.fullName();
}

function generateEmail(name, index) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
    const domains = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'protonmail.com'];
    return `${slug}.${index}@${rng.pick(domains)}`;
}

function generateCompanyName(country) {
    const prefix = rng.pick(COMPANY_PREFIXES);
    const suffix = rng.pick(COMPANY_SUFFIXES);
    const city = rng.pick(CITIES[country.code] || CITIES.MA);
    return `${prefix} ${city} ${suffix}`;
}

function generatePhone(country) {
    return `${country.phone} ${rng.int(600000000, 799999999)}`;
}

function generatePrice(country) {
    const base = rng.int(10, 50000);
    const currency = country.currency;
    return { amount: base, currency };
}

function generateProductName(category) {
    const names = PRODUCTS_BY_CATEGORY[category] || PRODUCTS_BY_CATEGORY['Electronics'];
    const brand = rng.pick(['Samsung', 'Apple', 'Nike', 'Adidas', 'Zara', 'H&M', 'LG', 'Sony', 'Huawei', 'Xiaomi', 'Bosch', 'Philips', 'Loreal', 'Nivea', 'Dior', 'Chanel', 'Gucci', 'Prada', 'H&M', 'Mango', 'Bershka', 'Pull&Bear', 'Stradivarius', 'Massimo Dutti']);
    const product = rng.pick(names);
    return `${brand} ${product} Pro`;
}

function generateDescription(language, productName) {
    if (language === 'ar') {
        return `منتج ${productName} عالي الجودة. متوفر في السوق المغربي والعربي. جودة ممتازة وسعر مناسب. اطلبه الآن واستمتع بالتوصيل السريع.`;
    } else if (language === 'fr') {
        return `Produit ${productName} de haute qualité. Disponible sur le marché marocain et international. Excellente qualité à un prix abordable. Commandez maintenant et profitez de la livraison rapide.`;
    }
    return `High quality ${productName} product. Available in the Moroccan and international market. Excellent quality at an affordable price. Order now and enjoy fast delivery.`;
}

function generateAdTitle(language, productName) {
    if (language === 'ar') {
        return `إعلان ${productName} - عرض خاص`;
    } else if (language === 'fr') {
        return `Publicité ${productName} - Offre spéciale`;
    }
    return `Advertisement for ${productName} - Special Offer`;
}

function generateReviewText(language, rating) {
    const positiveAr = ['ممتاز!', 'جودة رائعة', 'تعامل ممتاز', 'أنصح به بشدة', 'منتج ممتاز وسعر مناسب', 'خدمة سريعة واحترافية'];
    const negativeAr = ['سيء جداً', 'لم يلبي التوقعات', 'جودة متوسطة', 'تأخر التوصيل', 'تعامل سيء'];
    const positiveFr = ['Excellent!', 'Très bonne qualité', 'Service parfait', 'Je recommande vivement', 'Produit de qualité à bon prix', 'Livraison rapide et professionnelle'];
    const negativeFr = ['Très mauvais', 'N\'a pas répondu aux attentes', 'Qualité moyenne', 'Livraison en retard', 'Mauvais service'];
    const positiveEn = ['Excellent!', 'Great quality', 'Perfect service', 'Highly recommended', 'Quality product at good price', 'Fast and professional delivery'];
    const negativeEn = ['Very bad', 'Did not meet expectations', 'Average quality', 'Delivery was late', 'Poor service'];

    const pool = language === 'ar' ? (rating >= 4 ? positiveAr : negativeAr) :
        language === 'fr' ? (rating >= 4 ? positiveFr : negativeFr) :
        (rating >= 4 ? positiveEn : negativeEn);
    return rng.pick(pool);
}

function generateNotificationTitle(type, language) {
    if (language === 'ar') {
        const titles = ['إشعار جديد', 'تحديث مهم', 'رسالة جديدة', 'تأكيد طلب', 'عرض خاص', 'تنبيه النظام'];
        return rng.pick(titles);
    } else if (language === 'fr') {
        const titles = ['Nouvelle notification', 'Mise à jour importante', 'Nouveau message', 'Confirmation de commande', 'Offre spéciale', 'Alerte système'];
        return rng.pick(titles);
    }
    const titles = ['New notification', 'Important update', 'New message', 'Order confirmation', 'Special offer', 'System alert'];
    return rng.pick(titles);
}

function generateAnalyticsEvent() {
    const events = ['page_view', 'ad_view', 'ad_click', 'product_view', 'search', 'add_to_cart', 'purchase', 'favorite', 'share', 'signup', 'login', 'logout', 'profile_view', 'message_sent', 'review_posted'];
    return rng.pick(events);
}

// ===== Table Initialization =====
function ensureTables() {
    console.log('📦 Ensuring tables exist...');
    const tables = {
        users: `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT UNIQUE, password TEXT, role TEXT DEFAULT 'user',
            language TEXT DEFAULT 'ar', country TEXT, city TEXT, phone TEXT,
            is_verified INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        advertisers: `CREATE TABLE IF NOT EXISTS advertisers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            company_name TEXT, email TEXT UNIQUE, password TEXT, phone TEXT,
            website TEXT, country TEXT, city TEXT, is_verified INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        stores: `CREATE TABLE IF NOT EXISTS stores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            vendor_id INTEGER, store_name TEXT, description TEXT,
            logo_url TEXT, banner_url TEXT, country TEXT, city TEXT,
            is_active INTEGER DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        brands: `CREATE TABLE IF NOT EXISTS brands (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE, logo_url TEXT, website_url TEXT,
            description TEXT, country TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        products: `CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            brand_id INTEGER, name TEXT, description TEXT, image_url TEXT,
            category TEXT, price REAL, currency TEXT, country TEXT, city TEXT,
            stock INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        ads: `CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, product_name TEXT, title TEXT, description TEXT,
            image_url TEXT, video_url TEXT, country TEXT, city TEXT, category TEXT,
            brand TEXT, website_link TEXT, platform TEXT, status TEXT DEFAULT 'active',
            views INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0, favorites INTEGER DEFAULT 0,
            shares INTEGER DEFAULT 0, is_featured INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        campaigns: `CREATE TABLE IF NOT EXISTS campaigns (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, ad_id INTEGER, name TEXT,
            campaign_type TEXT, budget REAL, spent REAL DEFAULT 0,
            cpc REAL DEFAULT 0, cpm REAL DEFAULT 0, status TEXT DEFAULT 'active',
            start_date DATETIME, end_date DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        orders: `CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, store_id INTEGER, product_id INTEGER,
            quantity INTEGER, total_amount REAL, currency TEXT,
            status TEXT DEFAULT 'pending', country TEXT, city TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        messages: `CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER, receiver_id INTEGER, conversation_id INTEGER,
            message TEXT, is_read INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        reviews: `CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, user_id INTEGER, product_id INTEGER, ad_id INTEGER,
            rating INTEGER, review_text TEXT, status TEXT DEFAULT 'pending',
            is_flagged INTEGER DEFAULT 0, is_hidden INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        notifications: `CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, type TEXT, title TEXT, message TEXT,
            metadata TEXT, is_read INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        favorites: `CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, ad_id INTEGER, product_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`,
        analytics_events: `CREATE TABLE IF NOT EXISTS analytics_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER, event_type TEXT, target_type TEXT, target_id INTEGER,
            platform TEXT, city TEXT, country TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`
    };

    for (const [name, sql] of Object.entries(tables)) {
        db.exec(sql);
    }
    console.log('✅ Tables ready');
}

// ===== Bulk Data Generation =====
function generateUsers(count) {
    console.log(`👤 Generating ${count.toLocaleString()} users...`);
    const inserter = new BulkInserter('users', ['full_name', 'email', 'password', 'role', 'language', 'country', 'city', 'phone', 'is_verified', 'is_active'], 2000);
    const hashedPassword = crypto.createHash('sha256').update('password123').digest('hex');
    for (let i = 0; i < count; i++) {
        const country = rng.pick(COUNTRIES);
        const language = rng.chance(0.5) ? 'ar' : rng.chance(0.5) ? 'fr' : 'en';
        const name = generateName(country);
        const email = generateEmail(name, i);
        inserter.add([name, email, hashedPassword, rng.chance(0.05) ? 'admin' : 'user', language, country.code, rng.pick(CITIES[country.code] || CITIES.MA), generatePhone(country), rng.chance(0.3) ? 1 : 0, 1]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} users inserted`);
    return inserted;
}

function generateAdvertisers(count) {
    console.log(`🏢 Generating ${count.toLocaleString()} advertisers...`);
    const inserter = new BulkInserter('advertisers', ['company_name', 'email', 'password', 'phone', 'website', 'country', 'city', 'is_verified'], 2000);
    const hashedPassword = crypto.createHash('sha256').update('password123').digest('hex');
    for (let i = 0; i < count; i++) {
        const country = rng.pick(COUNTRIES);
        const companyName = generateCompanyName(country);
        const email = `advertiser.${i}@${rng.pick(['company.com', 'biz.com', 'corp.com', 'enterprise.com'])}`;
        inserter.add([companyName, email, hashedPassword, generatePhone(country), `https://${companyName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`, country.code, rng.pick(CITIES[country.code] || CITIES.MA), rng.chance(0.4) ? 1 : 0]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} advertisers inserted`);
    return inserted;
}

function generateStores(count, advertiserCount) {
    console.log(`🏬 Generating ${count.toLocaleString()} stores...`);
    const inserter = new BulkInserter('stores', ['vendor_id', 'store_name', 'description', 'logo_url', 'banner_url', 'country', 'city', 'is_active'], 2000);
    for (let i = 0; i < count; i++) {
        const vendorId = rng.int(1, advertiserCount);
        const country = rng.pick(COUNTRIES);
        const city = rng.pick(CITIES[country.code] || CITIES.MA);
        const storeName = `${rng.pick(['Store', 'Shop', 'Market', 'Boutique', 'Outlet'])} ${city} ${i}`;
        const language = rng.pick(LANGUAGES);
        inserter.add([vendorId, storeName, generateDescription(language, storeName), null, null, country.code, city, 1]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} stores inserted`);
    return inserted;
}

function generateBrands(count) {
    console.log(`🏷️ Generating ${count.toLocaleString()} brands...`);
    const inserter = new BulkInserter('brands', ['name', 'logo_url', 'website_url', 'description', 'country'], 2000);
    for (let i = 0; i < count; i++) {
        const country = rng.pick(COUNTRIES);
        const brandName = `${rng.pick(['Nova', 'Aura', 'Vertex', 'Zenith', 'Pulse', 'Orbit', 'Nexus', 'Quantum', 'Lumina', 'Crest', 'Harbor', 'Summit'])} ${rng.pick(['International', 'Global', 'Premium', 'Luxury', 'Modern', 'Classic', 'Royal', 'Elite'])} ${i}`;
        const language = rng.pick(LANGUAGES);
        inserter.add([brandName, null, `https://${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.com`, generateDescription(language, brandName), country.code]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} brands inserted`);
    return inserted;
}

function generateProducts(count, brandCount) {
    console.log(`📦 Generating ${count.toLocaleString()} products...`);
    const inserter = new BulkInserter('products', ['brand_id', 'name', 'description', 'image_url', 'category', 'price', 'currency', 'country', 'city', 'stock', 'is_active'], 2000);
    for (let i = 0; i < count; i++) {
        const brandId = rng.int(1, brandCount);
        const country = rng.pick(COUNTRIES);
        const city = rng.pick(CITIES[country.code] || CITIES.MA);
        const category = rng.pick(CATEGORIES);
        const name = generateProductName(category);
        const language = rng.pick(LANGUAGES);
        const price = rng.int(10, 50000);
        inserter.add([brandId, name, generateDescription(language, name), null, category, price, country.currency, country.code, city, rng.int(0, 500), 1]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} products inserted`);
    return inserted;
}

function generateAds(count, advertiserCount, brandCount) {
    console.log(`📢 Generating ${count.toLocaleString()} advertisements...`);
    const inserter = new BulkInserter('ads', ['advertiser_id', 'product_name', 'title', 'description', 'image_url', 'video_url', 'country', 'city', 'category', 'brand', 'website_link', 'platform', 'status', 'views', 'clicks', 'favorites', 'shares', 'is_featured'], 2000);
    const platforms = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'Snapchat', 'Google', 'LinkedIn', 'Twitter', 'Pinterest', 'WhatsApp'];
    for (let i = 0; i < count; i++) {
        const advertiserId = rng.int(1, advertiserCount);
        const country = rng.pick(COUNTRIES);
        const city = rng.pick(CITIES[country.code] || CITIES.MA);
        const category = rng.pick(CATEGORIES);
        const productName = generateProductName(category);
        const language = rng.pick(LANGUAGES);
        const brand = rng.pick(['Samsung', 'Apple', 'Nike', 'Adidas', 'Zara', 'H&M', 'LG', 'Sony', 'Huawei', 'Xiaomi']);
        const views = rng.int(0, 100000);
        const clicks = rng.int(0, Math.floor(views * 0.1));
        const status = rng.chance(0.8) ? 'active' : rng.pick(['pending', 'rejected', 'archived']);
        inserter.add([advertiserId, productName, generateAdTitle(language, productName), generateDescription(language, productName), null, null, country.code, city, category, brand, `https://example.com/${i}`, rng.pick(platforms), status, views, clicks, rng.int(0, Math.floor(views * 0.05)), rng.int(0, Math.floor(clicks * 0.3)), rng.chance(0.1) ? 1 : 0]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} advertisements inserted`);
    return inserted;
}

function generateCampaigns(count, advertiserCount, adCount) {
    console.log(`🎯 Generating ${count.toLocaleString()} campaigns...`);
    const inserter = new BulkInserter('campaigns', ['advertiser_id', 'ad_id', 'name', 'campaign_type', 'budget', 'spent', 'cpc', 'cpm', 'status', 'start_date', 'end_date'], 2000);
    const campaignTypes = ['cpc', 'cpm', 'cpa', 'flat'];
    for (let i = 0; i < count; i++) {
        const advertiserId = rng.int(1, advertiserCount);
        const adId = rng.int(1, adCount);
        const type = rng.pick(campaignTypes);
        const budget = rng.int(100, 100000);
        const spent = rng.int(0, Math.floor(budget * 0.9));
        const start = new Date(2024, 0, rng.int(1, 365));
        const end = new Date(start.getTime() + rng.int(30, 365) * 86400000);
        inserter.add([advertiserId, adId, `Campaign ${i}`, type, budget, spent, rng.int(1, 50), rng.int(1, 100), rng.chance(0.7) ? 'active' : 'paused', start.toISOString(), end.toISOString()]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} campaigns inserted`);
    return inserted;
}

function generateOrders(count, userCount, storeCount, productCount) {
    console.log(`🛒 Generating ${count.toLocaleString()} orders...`);
    const inserter = new BulkInserter('orders', ['user_id', 'store_id', 'product_id', 'quantity', 'total_amount', 'currency', 'status', 'country', 'city'], 2000);
    for (let i = 0; i < count; i++) {
        const userId = rng.int(1, userCount);
        const storeId = rng.int(1, storeCount);
        const productId = rng.int(1, productCount);
        const country = rng.pick(COUNTRIES);
        const quantity = rng.int(1, 10);
        const total = rng.int(10, 5000);
        inserter.add([userId, storeId, productId, quantity, total, country.currency, rng.pick(ORDER_STATUSES), country.code, rng.pick(CITIES[country.code] || CITIES.MA)]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} orders inserted`);
    return inserted;
}

function generateMessages(count, userCount) {
    console.log(`💬 Generating ${count.toLocaleString()} messages...`);
    const inserter = new BulkInserter('messages', ['sender_id', 'receiver_id', 'conversation_id', 'message', 'is_read'], 2000);
    const messagePools = {
        ar: ['مرحباً', 'كيف حالك؟', 'هل المنتج متوفر؟', 'كم السعر؟', 'شكراً لك', 'ممكن تخفيض؟', 'أريد الطلب الآن', 'هل التوصيل سريع؟', 'تم الاستلام', 'شكراً على التعامل'],
        fr: ['Bonjour', 'Comment ça va?', 'Le produit est-il disponible?', 'Quel est le prix?', 'Merci', 'Pouvez-vous réduire?', 'Je veux commander maintenant', 'La livraison est-elle rapide?', 'Reçu', 'Merci pour le service'],
        en: ['Hello', 'How are you?', 'Is the product available?', 'What is the price?', 'Thank you', 'Can you discount?', 'I want to order now', 'Is delivery fast?', 'Received', 'Thanks for the service']
    };
    for (let i = 0; i < count; i++) {
        const senderId = rng.int(1, userCount);
        let receiverId = rng.int(1, userCount);
        if (receiverId === senderId) receiverId = senderId === 1 ? 2 : senderId - 1;
        const conversationId = Math.min(senderId, receiverId) * 1000000 + Math.max(senderId, receiverId);
        const language = rng.pick(LANGUAGES);
        inserter.add([senderId, receiverId, conversationId, rng.pick(messagePools[language]), rng.chance(0.7) ? 1 : 0]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} messages inserted`);
    return inserted;
}

function generateReviews(count, advertiserCount, userCount, productCount, adCount) {
    console.log(`⭐ Generating ${count.toLocaleString()} reviews...`);
    const inserter = new BulkInserter('reviews', ['advertiser_id', 'user_id', 'product_id', 'ad_id', 'rating', 'review_text', 'status', 'is_flagged', 'is_hidden'], 2000);
    for (let i = 0; i < count; i++) {
        const advertiserId = rng.int(1, advertiserCount);
        const userId = rng.int(1, userCount);
        const productId = rng.int(1, productCount);
        const adId = rng.int(1, adCount);
        const rating = rng.int(1, 5);
        const language = rng.pick(LANGUAGES);
        inserter.add([advertiserId, userId, productId, adId, rating, generateReviewText(language, rating), rng.chance(0.8) ? 'approved' : rng.pick(['pending', 'rejected']), rng.chance(0.05) ? 1 : 0, rng.chance(0.02) ? 1 : 0]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} reviews inserted`);
    return inserted;
}

function generateNotifications(count, userCount) {
    console.log(`🔔 Generating ${count.toLocaleString()} notifications...`);
    const inserter = new BulkInserter('notifications', ['user_id', 'type', 'title', 'message', 'metadata', 'is_read'], 2000);
    const types = ['new_message', 'new_ad', 'order_update', 'promotion', 'system', 'subscription', 'verification', 'review'];
    for (let i = 0; i < count; i++) {
        const userId = rng.int(1, userCount);
        const type = rng.pick(types);
        const language = rng.pick(LANGUAGES);
        inserter.add([userId, type, generateNotificationTitle(type, language), generateDescription(language, 'notification'), null, rng.chance(0.6) ? 1 : 0]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} notifications inserted`);
    return inserted;
}

function generateFavorites(count, userCount, adCount, productCount) {
    console.log(`❤️ Generating ${count.toLocaleString()} favorites...`);
    const inserter = new BulkInserter('favorites', ['user_id', 'ad_id', 'product_id'], 2000);
    for (let i = 0; i < count; i++) {
        const userId = rng.int(1, userCount);
        const adId = rng.chance(0.6) ? rng.int(1, adCount) : null;
        const productId = adId ? null : rng.int(1, productCount);
        inserter.add([userId, adId, productId]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} favorites inserted`);
    return inserted;
}

function generateAnalytics(count, userCount) {
    console.log(`📊 Generating ${count.toLocaleString()} analytics records...`);
    const inserter = new BulkInserter('analytics_events', ['user_id', 'event_type', 'target_type', 'target_id', 'platform', 'city', 'country'], 5000);
    const platforms = ['web', 'mobile', 'ios', 'android', 'api'];
    for (let i = 0; i < count; i++) {
        const userId = rng.int(1, userCount);
        const eventType = generateAnalyticsEvent();
        const targetType = rng.pick(['ad', 'product', 'brand', 'advertiser', 'store']);
        const targetId = rng.int(1, 100000);
        const country = rng.pick(COUNTRIES);
        inserter.add([userId, eventType, targetType, targetId, rng.pick(platforms), rng.pick(CITIES[country.code] || CITIES.MA), country.code]);
    }
    const inserted = inserter.finish();
    console.log(`✅ ${inserted.toLocaleString()} analytics records inserted`);
    return inserted;
}

// ===== Main Seed Runner =====
async function runSeed() {
    console.log('🚀 Starting Adnazo Production Seed System');
    console.log(`📋 Mode: ${mode}`);
    console.log(`📊 Target counts:`, config);
    console.log('');

    const startTime = Date.now();
    ensureTables();

    // Clear existing data
    console.log('🗑️ Clearing existing seed data...');
    const tablesToClear = ['analytics_events', 'favorites', 'notifications', 'reviews', 'messages', 'orders', 'campaigns', 'ads', 'products', 'brands', 'stores', 'advertisers', 'users'];
    for (const table of tablesToClear) {
        try { db.exec(`DELETE FROM ${table}`); } catch (e) { /* table may not exist */ }
    }
    console.log('✅ Data cleared');

    // Generate data in dependency order
    const userCount = generateUsers(config.users);
    const advertiserCount = generateAdvertisers(config.advertisers);
    const storeCount = generateStores(config.stores, advertiserCount);
    const brandCount = generateBrands(config.brands);
    const productCount = generateProducts(config.products, brandCount);
    const adCount = generateAds(config.ads, advertiserCount, brandCount);
    generateCampaigns(config.campaigns, advertiserCount, adCount);
    generateOrders(config.orders, userCount, storeCount, productCount);
    generateMessages(config.messages, userCount);
    generateReviews(config.reviews, advertiserCount, userCount, productCount, adCount);
    generateNotifications(config.notifications, userCount);
    generateFavorites(config.favorites, userCount, adCount, productCount);
    generateAnalytics(config.analytics, userCount);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    console.log('');
    console.log('🎉 Seed completed successfully!');
    console.log(`⏱️ Total time: ${elapsed} seconds`);
    console.log('');
    console.log('📋 Summary:');
    console.log(`   Users: ${config.users.toLocaleString()}`);
    console.log(`   Advertisers: ${config.advertisers.toLocaleString()}`);
    console.log(`   Stores: ${config.stores.toLocaleString()}`);
    console.log(`   Brands: ${config.brands.toLocaleString()}`);
    console.log(`   Products: ${config.products.toLocaleString()}`);
    console.log(`   Ads: ${config.ads.toLocaleString()}`);
    console.log(`   Campaigns: ${config.campaigns.toLocaleString()}`);
    console.log(`   Orders: ${config.orders.toLocaleString()}`);
    console.log(`   Messages: ${config.messages.toLocaleString()}`);
    console.log(`   Reviews: ${config.reviews.toLocaleString()}`);
    console.log(`   Notifications: ${config.notifications.toLocaleString()}`);
    console.log(`   Favorites: ${config.favorites.toLocaleString()}`);
    console.log(`   Analytics: ${config.analytics.toLocaleString()}`);
    console.log(`   Total: ${(Object.values(config).reduce((a, b) => a + b, 0)).toLocaleString()} records`);
}

runSeed().catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
});