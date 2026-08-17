/**
 * Test suite for the i18n translation system (src/translations.js)
 *
 * Run with: node test-i18n.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  translations,
  t,
  getTranslations,
  getSupportedLanguages,
  getDefaultLanguage,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE
} = require('./src/translations');

test('exports the expected constants and functions', () => {
  assert.equal(typeof t, 'function');
  assert.equal(typeof getTranslations, 'function');
  assert.equal(typeof getSupportedLanguages, 'function');
  assert.equal(typeof getDefaultLanguage, 'function');
  assert.equal(typeof translations, 'object');
  assert.equal(Array.isArray(SUPPORTED_LANGUAGES), true);
  assert.equal(typeof DEFAULT_LANGUAGE, 'string');
});

test('DEFAULT_LANGUAGE is "ar"', () => {
  assert.equal(DEFAULT_LANGUAGE, 'ar');
  assert.equal(getDefaultLanguage(), 'ar');
});

test('SUPPORTED_LANGUAGES contains ar, en, and fr', () => {
  assert.deepEqual(SUPPORTED_LANGUAGES, ['ar', 'en', 'fr']);
  assert.deepEqual(getSupportedLanguages(), ['ar', 'en', 'fr']);
});

test('getSupportedLanguages returns a copy, not the original array', () => {
  const langs = getSupportedLanguages();
  langs.push('de');
  assert.deepEqual(getSupportedLanguages(), ['ar', 'en', 'fr']);
});

test('t() returns the Arabic translation for a known key', () => {
  assert.equal(t('home', 'ar'), 'الرئيسية');
  assert.equal(t('login', 'ar'), 'تسجيل الدخول');
  assert.equal(t('logout', 'ar'), 'تسجيل الخروج');
});

test('t() returns the English translation for a known key', () => {
  assert.equal(t('home', 'en'), 'Home');
  assert.equal(t('login', 'en'), 'Login');
  assert.equal(t('logout', 'en'), 'Logout');
});

test('t() falls back to the default language when lang is omitted', () => {
  assert.equal(t('home'), 'الرئيسية');
  assert.equal(t('search'), 'بحث');
});

test('t() returns the key itself for an unknown key', () => {
  assert.equal(t('nonexistent_key', 'en'), 'nonexistent_key');
  assert.equal(t('nonexistent_key', 'ar'), 'nonexistent_key');
  assert.equal(t('nonexistent_key'), 'nonexistent_key');
});

test('t() returns the French translation for a known key', () => {
  assert.equal(t('home', 'fr'), 'Accueil');
  assert.equal(t('login', 'fr'), 'Connexion');
  assert.equal(t('logout', 'fr'), 'Déconnexion');
  assert.equal(t('search', 'fr'), 'Recherche');
  assert.equal(t('dashboard', 'fr'), 'Tableau de bord');
});

test('t() returns the correct English value for a known key', () => {
  assert.equal(t('products', 'en'), 'Products');
  assert.equal(t('brands', 'en'), 'Brands');
  assert.equal(t('companies', 'en'), 'Companies');
});

test('t() falls back to default language for an unsupported language', () => {
  assert.equal(t('home', 'es'), 'الرئيسية');
  assert.equal(t('home', 'de'), 'الرئيسية');
});

test('getTranslations() returns a flat object of all keys for a language', () => {
  const en = getTranslations('en');
  assert.equal(typeof en, 'object');
  assert.equal(Object.keys(en).length, Object.keys(translations).length);
  assert.equal(en.home, 'Home');
  assert.equal(en.login, 'Login');
  assert.equal(en.logout, 'Logout');
});

test('getTranslations() defaults to Arabic when no language is given', () => {
  const ar = getTranslations();
  assert.equal(ar.home, 'الرئيسية');
  assert.equal(ar.login, 'تسجيل الدخول');
  assert.equal(ar.logout, 'تسجيل الخروج');
});

test('getTranslations() returns French translations when lang is "fr"', () => {
  const fr = getTranslations('fr');
  assert.equal(typeof fr, 'object');
  assert.equal(Object.keys(fr).length, Object.keys(translations).length);
  assert.equal(fr.home, 'Accueil');
  assert.equal(fr.login, 'Connexion');
  assert.equal(fr.logout, 'Déconnexion');
  assert.equal(fr.search, 'Recherche');
  assert.equal(fr.dashboard, 'Tableau de bord');
});

test('getTranslations() returns all expected keys', () => {
  const en = getTranslations('en');
  const expectedKeys = ['home', 'ads', 'products', 'brands', 'companies', 'search', 'login', 'register', 'dashboard', 'favorites', 'notifications', 'profile', 'logout'];
  expectedKeys.forEach(key => {
    assert.ok(key in en, 'Missing key: ' + key);
  });
});

test('translations object contains entries for all supported languages', () => {
  for (const key of Object.keys(translations)) {
    const entry = translations[key];
    assert.ok(entry.ar, 'Missing Arabic translation for key: ' + key);
    assert.ok(entry.en, 'Missing English translation for key: ' + key);
    assert.ok(entry.fr, 'Missing French translation for key: ' + key);
  }
});
