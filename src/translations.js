/**
 * Internationalization (i18n) Translation System
 * Provides translations for UI labels in multiple languages.
 * The user's preferred language is stored in the `language` column of the `users` table.
 */

// Supported languages
const SUPPORTED_LANGUAGES = ['ar', 'en', 'fr', 'es', 'de'];

// Default language (matches the DEFAULT value on the users.language column)
const DEFAULT_LANGUAGE = 'ar';

/**
 * Translation dictionary.
 * Keys are translation keys, values are objects keyed by language code.
 */
const translations = {
  home: {
    ar: 'الرئيسية',
    en: 'Home',
    fr: 'Accueil',
    es: 'Inicio'
  },
  ads: {
    ar: 'الإعلانات',
    en: 'Ads',
    fr: 'Publicités',
    es: 'Anuncios'
  },
  products: {
    ar: 'المنتجات',
    en: 'Products',
    fr: 'Produits',
    es: 'Productos'
  },
  brands: {
    ar: 'العلامات التجارية',
    en: 'Brands',
    fr: 'Marques',
    es: 'Marcas'
  },
  companies: {
    ar: 'الشركات',
    en: 'Companies',
    fr: 'Entreprises',
    es: 'Empresas'
  },
  search: {
    ar: 'بحث',
    en: 'Search',
    fr: 'Recherche',
    es: 'Buscar'
  },
  login: {
    ar: 'تسجيل الدخول',
    en: 'Login',
    fr: 'Connexion',
    es: 'Iniciar sesión'
  },
  register: {
    ar: 'إنشاء حساب',
    en: 'Register',
    fr: 'Inscription',
    es: 'Registrarse'
  },
  dashboard: {
    ar: 'لوحة التحكم',
    en: 'Dashboard',
    fr: 'Tableau de bord',
    es: 'Panel'
  },
  favorites: {
    ar: 'المفضلة',
    en: 'Favorites',
    fr: 'Favoris',
    es: 'Favoritos'
  },
  notifications: {
    ar: 'الإشعارات',
    en: 'Notifications',
    fr: 'Notifications',
    es: 'Notificaciones'
  },
  profile: {
    ar: 'الملف الشخصي',
    en: 'Profile',
    fr: 'Profil',
    es: 'Perfil'
  },
  logout: {
    ar: 'تسجيل الخروج',
    en: 'Logout',
    fr: 'Déconnexion',
    es: 'Cerrar sesión',
    de: 'Abmelden'
  }
};

/**
 * Get a translation for a given key and language.
 * Falls back to the default language if the requested language is not available.
 * Falls back to the key itself if no translation is found.
 *
 * @param {string} key - The translation key
 * @param {string} [lang] - The language code (e.g. 'ar', 'en')
 * @returns {string} The translated string
 */
function t(key, lang) {
  const language = lang || DEFAULT_LANGUAGE;
  const entry = translations[key];
  if (!entry) {
    return key;
  }
  return entry[language] || entry[DEFAULT_LANGUAGE] || key;
}

/**
 * Get all translations for a given language as a flat object.
 *
 * @param {string} [lang] - The language code
 * @returns {Object} An object mapping translation keys to translated strings
 */
function getTranslations(lang) {
  const language = lang || DEFAULT_LANGUAGE;
  const result = {};
  for (const key of Object.keys(translations)) {
    result[key] = t(key, language);
  }
  return result;
}

/**
 * Get the list of supported language codes.
 *
 * @returns {string[]}
 */
function getSupportedLanguages() {
  return [...SUPPORTED_LANGUAGES];
}

/**
 * Get the default language code.
 *
 * @returns {string}
 */
function getDefaultLanguage() {
  return DEFAULT_LANGUAGE;
}

module.exports = {
  translations,
  t,
  getTranslations,
  getSupportedLanguages,
  getDefaultLanguage,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE
};
