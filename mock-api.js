/**
 * Mock API - Local mock data for offline development
 * Replaces all backend API calls with local static data
 */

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
  { id: 11, name_ar: 'دبي', name_en: 'Dubai', region: 'Dubai', country_id: 5, is_major: 1 }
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

const MOCK_TRENDING_ADS = {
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
};

const MOCK_STATS = {
  total_ads: 1250,
  total_products: 850,
  total_brands: 320,
  total_users: 15000,
  total_views: 2500000
};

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

// API mock function - returns local data instead of fetching
function mockApi(endpoint) {
  return new Promise((resolve) => {
    setTimeout(() => {
      if (endpoint.includes('/api/countries')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_COUNTRIES) });
      } else if (endpoint.includes('/api/cities')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_CITIES) });
      } else if (endpoint.includes('/api/categories')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_CATEGORIES) });
      } else if (endpoint.includes('/api/platforms')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_PLATFORMS) });
      } else if (endpoint.includes('/api/ai-search/trending') || endpoint.includes('/api/trending')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_TRENDING) });
      } else if (endpoint.includes('/api/recommendations/trending')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_TRENDING_ADS) });
      } else if (endpoint.includes('/api/stats')) {
        resolve({ ok: true, json: () => Promise.resolve(MOCK_STATS) });
      } else {
        resolve({ ok: true, json: () => Promise.resolve([]) });
      }
    }, 100);
  });
}

// Override global fetch for ALL API calls (relative and absolute)
const originalFetch = window.fetch;
window.fetch = function(url, options) {
  const urlStr = String(url);
  // Intercept ALL /api/ requests - both relative and with localhost/127.0.0.1 hosts
  if (urlStr.includes('/api/')) {
    return mockApi(urlStr);
  }
  return originalFetch(url, options);
};
