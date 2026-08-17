/**
 * Localization Core Service (Phase 15.5)
 */
const legacyTranslations = require('../translations');
const translationManager = require('./translation-manager');
const { ensureSchema } = require('./global-platform-schema');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const SUPPORTED_LANGUAGES = [
    { code: 'ar', name: 'Arabic', nativeName: 'العربية', direction: 'rtl' },
    { code: 'en', name: 'English', nativeName: 'English', direction: 'ltr' },
    { code: 'fr', name: 'French', nativeName: 'Français', direction: 'ltr' },
    { code: 'es', name: 'Spanish', nativeName: 'Español', direction: 'ltr' },
    { code: 'de', name: 'German', nativeName: 'Deutsch', direction: 'ltr' }
];

const RTL_LANGUAGES = new Set(['ar']);
const FALLBACK_CHAIN = ['ar', 'en', 'fr', 'es', 'de'];
const DEFAULT_LANGUAGE = legacyTranslations.DEFAULT_LANGUAGE || 'ar';

const PLURAL_RULES = {
    en: (n) => (n === 1 ? 'one' : 'other'),
    ar: (n) => {
        if (n === 0) return 'zero';
        if (n === 1) return 'one';
        if (n === 2) return 'two';
        if (n % 100 >= 3 && n % 100 <= 10) return 'few';
        if (n % 100 >= 11) return 'many';
        return 'other';
    },
    fr: (n) => (n <= 1 ? 'one' : 'other'),
    es: (n) => (n === 1 ? 'one' : 'other'),
    de: (n) => (n === 1 ? 'one' : 'other')
};

const GERMAN_FALLBACK = {
    home: 'Startseite', ads: 'Anzeigen', products: 'Produkte', brands: 'Marken',
    companies: 'Unternehmen', search: 'Suche', login: 'Anmelden', register: 'Registrieren',
    dashboard: 'Dashboard', favorites: 'Favoriten', notifications: 'Benachrichtigungen',
    profile: 'Profil', logout: 'Abmelden'
};

function normalizeLocale(input) {
    if (!input) return DEFAULT_LANGUAGE;
    const code = String(input).toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LANGUAGES.some(l => l.code === code) ? code : DEFAULT_LANGUAGE;
}

function detectLocale({ acceptLanguage, userLanguage, countryCode } = {}) {
    if (userLanguage) return normalizeLocale(userLanguage);
    if (acceptLanguage) {
        const parts = acceptLanguage.split(',').map(p => p.trim().split(';')[0]);
        for (const part of parts) {
            const loc = normalizeLocale(part);
            if (loc !== DEFAULT_LANGUAGE || part.startsWith('ar')) return loc;
        }
    }
    if (countryCode) {
        const map = { MA: 'ar', FR: 'fr', DE: 'de', ES: 'es', US: 'en', GB: 'en', CA: 'en' };
        if (map[countryCode]) return map[countryCode];
    }
    return DEFAULT_LANGUAGE;
}

function isRTL(locale) {
    return RTL_LANGUAGES.has(normalizeLocale(locale));
}

function getDirection(locale) {
    return isRTL(locale) ? 'rtl' : 'ltr';
}

function getSupportedLanguages() {
    return SUPPORTED_LANGUAGES.map(l => ({ ...l, rtl: l.direction === 'rtl' }));
}

function translate(key, locale, params = {}) {
    const lang = normalizeLocale(locale);
    let value = translationManager.getTranslation(key, lang);
    if ((!value || value === key) && lang === 'de' && GERMAN_FALLBACK[key]) {
        value = GERMAN_FALLBACK[key];
    }
    if (!value || value === key) {
        const entry = legacyTranslations.translations[key];
        if (entry && entry[lang]) value = entry[lang];
    }
    if (!value || value === key) {
        for (const fb of FALLBACK_CHAIN) {
            if (fb === lang) continue;
            const entry = legacyTranslations.translations[key];
            if (entry && entry[fb]) { value = entry[fb]; break; }
            if (fb === 'de' && GERMAN_FALLBACK[key]) { value = GERMAN_FALLBACK[key]; break; }
        }
    }
    if (!value || value === key) value = key;
    return interpolate(value, params);
}

function interpolate(text, params) {
    return String(text).replace(/\{\{(\w+)\}\}/g, (_, k) => (params[k] != null ? params[k] : `{{${k}}}`));
}

function pluralize(key, count, locale) {
    const lang = normalizeLocale(locale);
    const rule = (PLURAL_RULES[lang] || PLURAL_RULES.en)(count);
    const pluralKey = `${key}_${rule}`;
    let text = translate(pluralKey, lang);
    if (text === pluralKey) text = translate(key, lang);
    return interpolate(text, { count });
}

function getTranslationsForLocale(locale) {
    const lang = normalizeLocale(locale);
    const legacy = legacyTranslations.getTranslations(lang);
    const managed = translationManager.getAllForLocale(lang);
    const merged = { ...legacy, ...managed };
    if (lang === 'de') Object.assign(merged, GERMAN_FALLBACK);
    return merged;
}

function switchLanguage(userId, newLocale, context = {}) {
    const locale = normalizeLocale(newLocale);
    if (userId) {
        try {
            const { db } = require('../../db');
            db.prepare('UPDATE users SET language = ? WHERE id = ?').run(locale, userId);
        } catch (_) {}
    }
    eventTracker.trackLanguageUsage(locale, userId, context);
    return { locale, direction: getDirection(locale), rtl: isRTL(locale) };
}

function getLocaleConfig(locale) {
    const lang = normalizeLocale(locale);
    const meta = SUPPORTED_LANGUAGES.find(l => l.code === lang) || SUPPORTED_LANGUAGES[0];
    return {
        locale: lang,
        direction: meta.direction,
        rtl: meta.direction === 'rtl',
        name: meta.name,
        nativeName: meta.nativeName,
        fallbackChain: FALLBACK_CHAIN
    };
}

module.exports = {
    SUPPORTED_LANGUAGES, RTL_LANGUAGES, FALLBACK_CHAIN, DEFAULT_LANGUAGE,
    normalizeLocale, detectLocale, isRTL, getDirection, getSupportedLanguages,
    translate, pluralize, getTranslationsForLocale, switchLanguage, getLocaleConfig,
    t: translate
};
