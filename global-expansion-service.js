const { db } = require("./db");

const LANGUAGES = [
    { code: 'ar', name: 'Arabic', native_name: 'العربية', flag: '🇸🇦' },
    { code: 'en', name: 'English', native_name: 'English', flag: '🇬🇧' },
    { code: 'fr', name: 'French', native_name: 'Français', flag: '🇫🇷' },
    { code: 'es', name: 'Spanish', native_name: 'Español', flag: '🇪🇸' }
];

const CURRENCIES = [
    { code: 'MAD', symbol: 'د.م.', rate: 1 },
    { code: 'USD', symbol: '$', rate: 0.10 },
    { code: 'EUR', symbol: '€', rate: 0.092 },
    { code: 'GBP', symbol: '£', rate: 0.079 },
    { code: 'SAR', symbol: '﷼', rate: 0.375 },
    { code: 'AED', symbol: 'د.إ', rate: 0.367 }
];

function getLanguages() { return db.prepare(`SELECT * FROM languages WHERE is_active = 1`).all(); }
function getCurrencies() { return db.prepare(`SELECT * FROM currencies ORDER BY id`).all(); }
function getCountries() { return db.prepare(`SELECT * FROM countries WHERE active = 1 ORDER BY name`).all(); }
function getCities() { return db.prepare(`SELECT * FROM cities ORDER BY name`).all(); }
function getMoroccoCities() { return db.prepare(`SELECT * FROM morocco_cities ORDER BY name_en`).all(); }
function getTaxes() { return db.prepare(`SELECT * FROM tax_rules WHERE active = 1`).all(); }
function getRegions() { return db.prepare(`SELECT * FROM regions`).all(); }
function getPrivacyConsents() { return db.prepare(`SELECT * FROM privacy_consents`).all(); }
function savePrivacyConsent(userId, cookie, marketing, analytics) {
    const existing = db.prepare(`SELECT * FROM privacy_consents WHERE user_id = ?`).get(userId);
    if (existing) {
        db.prepare(`UPDATE privacy_consents SET cookie_consent = ?, marketing_consent = ?, analytics_consent = ? WHERE user_id = ?`).run(cookie, marketing, analytics, userId);
        return { id: existing.id, user_id: userId, cookie_consent: cookie, marketing_consent: marketing, analytics_consent: analytics };
    }
    const r = db.prepare(`INSERT INTO privacy_consents (user_id, cookie_consent, marketing_consent, analytics_consent) VALUES (?,?,?,?)`).run(userId, cookie, marketing, analytics);
    return { id: r.lastInsertRowid, user_id: userId, cookie_consent: cookie, marketing_consent: marketing, analytics_consent: analytics };
}
function getAdminGlobal() {
    return {
        languages: LANGUAGES,
        currencies: CURRENCIES,
        countries: getCountries(),
        taxes: getTaxes(),
        regions: getRegions(),
        shippingZones: db.prepare(`SELECT * FROM shipping_zones`).all(),
        geoTargets: db.prepare(`SELECT * FROM geo_targets`).all(),
        cookieConsents: db.prepare(`SELECT COUNT(*) c FROM cookie_consents`).get().c,
        gdprRequests: db.prepare(`SELECT COUNT(*) c FROM gdpr_requests`).get().c,
        terms: db.prepare(`SELECT * FROM terms_documents WHERE is_active = 1`).all()
    };
}

module.exports = { getLanguages, getCurrencies, getCountries, getCities, getMoroccoCities, getTaxes, getRegions, getPrivacyConsents, savePrivacyConsent, getAdminGlobal };
