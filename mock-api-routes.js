/**
 * Mock API Routes - Temporary data for frontend without backend
 * Fixes 404/503 errors for all API routes
 */
const express = require('express');
const router = express.Router();

// ===== Mock Data =====
const MOCK_STATS = {
    total_ads: 1250,
    total_products: 850,
    total_brands: 320,
    total_users: 15000,
    total_views: 2500000
};

const MOCK_COUNTRIES = [
    { id: 1, name_ar: 'المغرب', name_en: 'Morocco', iso_code: 'MA', phone_code: '+212', continent: 'Africa', flag_emoji: '🇲🇦', currency: 'MAD', is_active: 1 },
    { id: 2, name_ar: 'إسبانيا', name_en: 'Spain', iso_code: 'ES', phone_code: '+34', continent: 'Europe', flag_emoji: '🇪🇸', currency: 'EUR', is_active: 1 },
    { id: 3, name_ar: 'فرنسا', name_en: 'France', iso_code: 'FR', phone_code: '+33', continent: 'Europe', flag_emoji: '🇫🇷', currency: 'EUR', is_active: 1 },
    { id: 4, name_ar: 'السعودية', name_en: 'Saudi Arabia', iso_code: 'SA', phone_code: '+966', continent: 'Asia', flag_emoji: '🇸🇦', currency: 'SAR', is_active: 1 },
    { id: 5, name_ar: 'الإمارات', name_en: 'UAE', iso_code: 'AE', phone_code: '+971', continent: 'Asia', flag_emoji: '🇦🇪', currency: 'AED', is_active: 1 },
    { id: 6, name_ar: 'الجزائر', name_en: 'Algeria', iso_code: 'DZ', phone_code: '+213', continent: 'Africa', flag_emoji: '🇩🇿', currency: 'DZD', is_active: 1 },
    { id: 7, name_ar: 'تونس', name_en: 'Tunisia', iso_code: 'TN', phone_code: '+216', continent: 'Africa', flag_emoji: '🇹🇳', currency: 'TND', is_active: 1 },
    { id: 8, name_ar: 'مصر', name_en: 'Egypt', iso_code: 'EG', phone_code: '+20', continent: 'Africa', flag_emoji: '🇪🇬', currency: 'EGP', is_active: 1 }
];

const MOCK_CITIES = [
    { id: 1, name_ar: 'الدار البيضاء', name_en: 'Casablanca', region: 'Casablanca-Settat', country_id: 1, is_major: 1 },
    { id: 2, name_ar: 'الرباط', name_en: 'Rabat', region: 'Rabat-Salé-Kénitra', country_id: 1, is_major: 1 },
    { id: 3, name_ar: 'مراكش', name_en: 'Marrakech', region: 'Marrakech-Safi', country_id: 1, is_major: 1 },
    { id: 4, name_ar: 'طنجة', name_en: 'Tangier', region: 'Tanger-Tétouan', country_id: 1, is_major: 1 },
    { id: 5, name_ar: 'فاس', name_en: 'Fez', region: 'Fès-Meknès', country_id: 1, is_major: 1 },
    { id: 6, name_ar: 'أكادير', name_en: 'Agadir', region: 'Souss-Massa', country_id: 1, is_major: 1 },
    { id: 7, name_ar: 'مدريد', name_en: 'Madrid', region: 'Madrid', country_id: 2, is_major: 1 },
    { id: 8, name_ar: 'برشلونة', name_en: 'Barcelona', region: 'Catalonia', country_id: 2, is_major: 1 },
    { id: 9, name_ar: 'باريس', name_en: 'Paris', region: 'Île-de-France', country_id: 3, is_major: 1 },
    { id: 10, name_ar: 'الرياض', name_en: 'Riyadh', region: 'Riyadh', country_id: 4, is_major: 1 },
    { id: 11, name_ar: 'دبي', name_en: 'Dubai', region: 'Dubai', country_id: 5, is_major: 1 },
    { id: 12, name_ar: 'الجزائر العاصمة', name_en: 'Algiers', region: 'Algiers', country_id: 6, is_major: 1 },
    { id: 13, name_ar: 'تونس العاصمة', name_en: 'Tunis', region: 'Tunis', country_id: 7, is_major: 1 },
    { id: 14, name_ar: 'القاهرة', name_en: 'Cairo', region: 'Cairo', country_id: 8, is_major: 1 }
];

const MOCK_CATEGORIES = [
    { id: 1, name_ar: 'إلكترونيات', name_en: 'Electronics', icon: '📱', description: 'الهواتف والحواسيب', is_active: 1 },
    { id: 2, name_ar: 'سيارات', name_en: 'Vehicles', icon: '🚗', description: 'السيارات والمركبات', is_active: 1 },
    { id: 3, name_ar: 'عقارات', name_en: 'Real Estate', icon: '🏠', description: 'البيع والشراء والإيجار', is_active: 1 },
    { id: 4, name_ar: 'أزياء', name_en: 'Fashion', icon: '👗', description: 'الملابس والأحذية', is_active: 1 },
    { id: 5, name_ar: 'تجميل', name_en: 'Beauty', icon: '💄', description: 'مستحضرات التجميل', is_active: 1 },
    { id: 6, name_ar: 'رياضة', name_en: 'Sports', icon: '⚽', description: 'المعدات الرياضية', is_active: 1 },
    { id: 7, name_ar: 'خدمات', name_en: 'Services', icon: '🛠️', description: 'الخدمات المهنية', is_active: 1 },
    { id: 8, name_ar: 'وظائف', name_en: 'Jobs', icon: '💼', description: 'فرص العمل', is_active: 1 },
    { id: 9, name_ar: 'سياحة', name_en: 'Tourism', icon: '✈️', description: 'السفر والفنادق', is_active: 1 },
    { id: 10, name_ar: 'مطاعم', name_en: 'Restaurants', icon: '🍽️', description: 'المطاعم والمقاهي', is_active: 1 }
];

const MOCK_PLATFORMS = [
    { id: 1, name: 'facebook', display_name_ar: 'فيسبوك', display_name_en: 'Facebook', color_hex: '#1877F2', icon_emoji: '📘', is_active: 1 },
    { id: 2, name: 'instagram', display_name_ar: 'إنستغرام', display_name_en: 'Instagram', color_hex: '#E4405F', icon_emoji: '📷', is_active: 1 },
    { id: 3, name: 'tiktok', display_name_ar: 'تيك توك', display_name_en: 'TikTok', color_hex: '#000000', icon_emoji: '🎵', is_active: 1 },
    { id: 4, name: 'youtube', display_name_ar: 'يوتيوب', display_name_en: 'YouTube', color_hex: '#FF0000', icon_emoji: '🎬', is_active: 1 },
    { id: 5, name: 'snapchat', display_name_ar: 'سناب شات', display_name_en: 'Snapchat', color_hex: '#FFFC00', icon_emoji: '👻', is_active: 1 },
    { id: 6, name: 'x', display_name_ar: 'إكس', display_name_en: 'X', color_hex: '#000000', icon_emoji: '✖️', is_active: 1 },
    { id: 7, name: 'linkedin', display_name_ar: 'لينكد إن', display_name_en: 'LinkedIn', color_hex: '#0A66C2', icon_emoji: '💼', is_active: 1 },
    { id: 8, name: 'whatsapp', display_name_ar: 'واتساب', display_name_en: 'WhatsApp', color_hex: '#25D366', icon_emoji: '💬', is_active: 1 }
];

const MOCK_TRENDING = [
    { query: 'هاتف ذكي', count: 1250 },
    { query: 'سيارة', count: 980 },
    { query: 'شقة للبيع', count: 850 },
    { query: 'لابتوب', count: 720 },
    { query: 'أحذية رياضية', count: 640 },
    { query: 'ساعة', count: 510 },
    { query: 'كاميرا', count: 430 },
    { query: 'دراجة', count: 350 }
];

// ===== GET /api/stats =====
router.get('/stats', (req, res) => {
    res.json(MOCK_STATS);
});

// ===== GET /api/countries =====
router.get('/countries', (req, res) => {
    res.json(MOCK_COUNTRIES);
});

// ===== GET /api/countries/:id =====
router.get('/countries/:id', (req, res) => {
    const country = MOCK_COUNTRIES.find(c => c.id === parseInt(req.params.id));
    if (!country) return res.status(404).json({ message: 'Country not found' });
    res.json(country);
});

// ===== GET /api/cities =====
router.get('/cities', (req, res) => {
    const { country_id } = req.query;
    if (country_id) {
        return res.json(MOCK_CITIES.filter(c => c.country_id === parseInt(country_id)));
    }
    res.json(MOCK_CITIES);
});

// ===== GET /api/cities/:id =====
router.get('/cities/:id', (req, res) => {
    const city = MOCK_CITIES.find(c => c.id === parseInt(req.params.id));
    if (!city) return res.status(404).json({ message: 'City not found' });
    res.json(city);
});

// ===== GET /api/categories =====
router.get('/categories', (req, res) => {
    res.json(MOCK_CATEGORIES);
});

// ===== GET /api/categories/:id =====
router.get('/categories/:id', (req, res) => {
    const category = MOCK_CATEGORIES.find(c => c.id === parseInt(req.params.id));
    if (!category) return res.status(404).json({ message: 'Category not found' });
    res.json(category);
});

// ===== GET /api/platforms =====
router.get('/platforms', (req, res) => {
    res.json(MOCK_PLATFORMS);
});

// ===== GET /api/platforms/:name =====
router.get('/platforms/:name', (req, res) => {
    const platform = MOCK_PLATFORMS.find(p => p.name === req.params.name);
    if (!platform) return res.status(404).json({ message: 'Platform not found' });
    res.json(platform);
});

// ===== GET /api/trending =====
router.get('/trending', (req, res) => {
    res.json(MOCK_TRENDING);
});

// ===== GET /api/ai-search/trending =====
router.get('/ai-search/trending', (req, res) => {
    res.json(MOCK_TRENDING);
});

// ===== GET /api/recommendations/trending =====
router.get('/recommendations/trending', (req, res) => {
    res.json({
        ads: [
            {
                id: 1,
                title: 'هاتف ذكي جديد iPhone 15',
                product_name: 'iPhone 15',
                description: 'أحدث هواتف أبل مع كاميرا متطورة',
                image_url: 'https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=800&q=80',
                brand: 'Apple',
                category: 'إلكترونيات',
                country: 'المغرب',
                city: 'الدار البيضاء',
                platform: 'facebook',
                views: 1250,
                favorites: 320,
                status: 'active'
            },
            {
                id: 2,
                title: 'سيارة تويوتا كامري 2023',
                product_name: 'Toyota Camry',
                description: 'سيارة بحالة ممتازة',
                image_url: 'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=800&q=80',
                brand: 'Toyota',
                category: 'سيارات',
                country: 'المغرب',
                city: 'الرباط',
                platform: 'instagram',
                views: 980,
                favorites: 210,
                status: 'active'
            },
            {
                id: 3,
                title: 'شقة للبيع في مراكش',
                product_name: 'شقة فاخرة',
                description: 'شقة 3 غرف في وسط المدينة',
                image_url: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80',
                brand: 'Marrakech Realty',
                category: 'عقارات',
                country: 'المغرب',
                city: 'مراكش',
                platform: 'tiktok',
                views: 850,
                favorites: 180,
                status: 'active'
            },
            {
                id: 4,
                title: 'لابتوب MacBook Pro',
                product_name: 'MacBook Pro 14',
                description: 'لابتوب احترافي للعمل',
                image_url: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
                brand: 'Apple',
                category: 'إلكترونيات',
                country: 'فرنسا',
                city: 'باريس',
                platform: 'youtube',
                views: 720,
                favorites: 150,
                status: 'active'
            }
        ],
        products: []
    });
});

// ===== GET /api/age-groups =====
router.get('/age-groups', (req, res) => {
    res.json([
        { id: 1, name: '18-24', label_ar: '18-24 سنة', label_en: '18-24 years' },
        { id: 2, name: '25-34', label_ar: '25-34 سنة', label_en: '25-34 years' },
        { id: 3, name: '35-44', label_ar: '35-44 سنة', label_en: '35-44 years' },
        { id: 4, name: '45-54', label_ar: '45-54 سنة', label_en: '45-54 years' },
        { id: 5, name: '55+', label_ar: '55+ سنة', label_en: '55+ years' }
    ]);
});

// ===== GET /api/genders =====
router.get('/genders', (req, res) => {
    res.json([
        { id: 1, name: 'male', label_ar: 'ذكر', label_en: 'Male' },
        { id: 2, name: 'female', label_ar: 'أنثى', label_en: 'Female' },
        { id: 3, name: 'all', label_ar: 'الكل', label_en: 'All' }
    ]);
});

// ===== GET /api/ad-types =====
router.get('/ad-types', (req, res) => {
    res.json([
        { id: 1, name: 'image', label_ar: 'صورة', label_en: 'Image' },
        { id: 2, name: 'video', label_ar: 'فيديو', label_en: 'Video' },
        { id: 3, name: 'carousel', label_ar: 'كاروسيل', label_en: 'Carousel' },
        { id: 4, name: 'story', label_ar: 'ستوري', label_en: 'Story' }
    ]);
});

// ===== GET /api/ad-objectives =====
router.get('/ad-objectives', (req, res) => {
    res.json([
        { id: 1, name: 'reach', label_ar: 'الوصول', label_en: 'Reach' },
        { id: 2, name: 'traffic', label_ar: 'زيارات', label_en: 'Traffic' },
        { id: 3, name: 'engagement', label_ar: 'تفاعل', label_en: 'Engagement' },
        { id: 4, name: 'conversions', label_ar: 'تحويلات', label_en: 'Conversions' },
        { id: 5, name: 'brand_awareness', label_ar: 'وعي بالعلامة', label_en: 'Brand Awareness' }
    ]);
});

// ===== GET /api/languages =====
router.get('/languages', (req, res) => {
    res.json([
        { id: 1, name: 'arabic', display_name_ar: 'العربية', display_name_en: 'Arabic', is_active: 1 },
        { id: 2, name: 'french', display_name_ar: 'الفرنسية', display_name_en: 'French', is_active: 1 },
        { id: 3, name: 'english', display_name_ar: 'الإنجليزية', display_name_en: 'English', is_active: 1 },
        { id: 4, name: 'spanish', display_name_ar: 'الإسبانية', display_name_en: 'Spanish', is_active: 1 }
    ]);
});

// ===== GET /api/interests =====
router.get('/interests', (req, res) => {
    res.json([
        { id: 1, name: 'technology', name_ar: 'تقنية', category: 'electronics', is_active: 1 },
        { id: 2, name: 'fashion', name_ar: 'أزياء', category: 'fashion', is_active: 1 },
        { id: 3, name: 'sports', name_ar: 'رياضة', category: 'sports', is_active: 1 },
        { id: 4, name: 'travel', name_ar: 'سفر', category: 'tourism', is_active: 1 },
        { id: 5, name: 'food', name_ar: 'طعام', category: 'restaurants', is_active: 1 },
        { id: 6, name: 'beauty', name_ar: 'تجميل', category: 'beauty', is_active: 1 },
        { id: 7, name: 'automotive', name_ar: 'سيارات', category: 'vehicles', is_active: 1 },
        { id: 8, name: 'real_estate', name_ar: 'عقارات', category: 'real_estate', is_active: 1 }
    ]);
});

// ===== GET /api/health =====
router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'adsmarket', timestamp: new Date().toISOString() });
});

module.exports = router;