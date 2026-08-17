/**
 * Client-side Internationalization (i18n) Utility
 *
 * Fetches translations from the server's /api/translations endpoint and
 * provides a `t()` function for translating UI labels in the browser.
 *
 * Usage:
 *   // Initialize (call once on page load, after auth token is available)
 *   await i18n.init();
 *
 *   // Translate a key
 *   const label = i18n.t('home'); // → "الرئيسية" (Arabic) or "Home" (English)
 *
 *   // Switch language
 *   await i18n.setLanguage('en');
 *
 *   // Get current language
 *   const lang = i18n.getLanguage(); // → 'ar' or 'en'
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.i18n = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Default language (matches the server-side DEFAULT_LANGUAGE)
    var DEFAULT_LANGUAGE = 'ar';

    // Supported languages (matches the server-side SUPPORTED_LANGUAGES)
    var SUPPORTED_LANGUAGES = ['ar', 'en'];

    // Internal state
    var state = {
        language: DEFAULT_LANGUAGE,
        translations: {},
        supportedLanguages: SUPPORTED_LANGUAGES,
        defaultLanguage: DEFAULT_LANGUAGE,
        initialized: false
    };

    /**
     * Fetch translations from the server.
     * If a token is available, it will be sent for authenticated requests.
     *
     * @param {string} [lang] - Optional language override
     * @returns {Promise<Object>} The translations object
     */
    function fetchTranslations(lang) {
        var language = lang || state.language;
        var url = '/api/translations?lang=' + encodeURIComponent(language);

        var headers = {
            'Content-Type': 'application/json'
        };

        // Include auth token if available
        var token = localStorage.getItem('token');
        if (token) {
            headers['Authorization'] = 'Bearer ' + token;
        }

        return fetch(url, { headers: headers })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error('Failed to fetch translations: ' + response.status);
                }
                return response.json();
            })
            .then(function (data) {
                state.language = data.language || language;
                state.translations = data.translations || {};
                state.supportedLanguages = data.supported_languages || SUPPORTED_LANGUAGES;
                state.defaultLanguage = data.default_language || DEFAULT_LANGUAGE;
                state.initialized = true;
                return data;
            })
            .catch(function (err) {
                console.error('i18n: Failed to fetch translations, using defaults:', err.message);
                // Fall back to default language
                state.language = DEFAULT_LANGUAGE;
                state.initialized = true;
                return { language: DEFAULT_LANGUAGE, translations: {} };
            });
    }

    /**
     * Initialize the i18n system.
     * Fetches translations for the user's preferred language (or default).
     *
     * @param {string} [lang] - Optional language to initialize with
     * @returns {Promise<Object>} The translations object
     */
    function init(lang) {
        var language = lang || state.language;

        // Check for saved language preference in localStorage
        var savedLang = localStorage.getItem('i18n_language');
        if (savedLang && SUPPORTED_LANGUAGES.includes(savedLang)) {
            language = savedLang;
        }

        return fetchTranslations(language);
    }

    /**
     * Get a translation for a given key.
     * Falls back to the key itself if no translation is found.
     *
     * @param {string} key - The translation key
     * @param {string} [lang] - Optional language override
     * @returns {string} The translated string
     */
    function t(key, lang) {
        var language = lang || state.language;
        var translation = state.translations[key];

        if (!translation) {
            // Try default language as fallback
            if (language !== state.defaultLanguage) {
                translation = state.translations[key];
            }
        }

        return translation || key;
    }

    /**
     * Get all translations for the current language.
     *
     * @returns {Object} The translations object
     */
    function getTranslations() {
        return state.translations;
    }

    /**
     * Get the current language code.
     *
     * @returns {string} The current language code
     */
    function getLanguage() {
        return state.language;
    }

    /**
     * Get the list of supported language codes.
     *
     * @returns {string[]}
     */
    function getSupportedLanguages() {
        return state.supportedLanguages.slice();
    }

    /**
     * Get the default language code.
     *
     * @returns {string}
     */
    function getDefaultLanguage() {
        return state.defaultLanguage;
    }

    /**
     * Switch to a different language.
     * Fetches new translations and saves the preference to localStorage.
     *
     * @param {string} lang - The language code to switch to
     * @returns {Promise<Object>} The new translations object
     */
    function setLanguage(lang) {
        if (!SUPPORTED_LANGUAGES.includes(lang)) {
            console.warn('i18n: Unsupported language "' + lang + '", falling back to default.');
            lang = DEFAULT_LANGUAGE;
        }

        state.language = lang;
        localStorage.setItem('i18n_language', lang);

        // Update HTML lang attribute and direction
        if (typeof document !== 'undefined') {
            document.documentElement.lang = lang;
            document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
        }

        return fetchTranslations(lang);
    }

    /**
     * Check if the current language is RTL (right-to-left).
     *
     * @returns {boolean}
     */
    function isRTL() {
        return state.language === 'ar';
    }

    /**
     * Update all elements with data-i18n attributes on the page.
     * Call this after init() or setLanguage() to refresh the UI.
     */
    function updateUI() {
        if (typeof document === 'undefined') return;

        var elements = document.querySelectorAll('[data-i18n]');
        elements.forEach(function (el) {
            var key = el.getAttribute('data-i18n');
            var translation = t(key);
            if (translation && translation !== key) {
                if (el.tagName === 'INPUT' && el.type === 'placeholder') {
                    el.placeholder = translation;
                } else if (el.tagName === 'INPUT' && el.type === 'submit') {
                    el.value = translation;
                } else {
                    el.textContent = translation;
                }
            }
        });
    }

    return {
        init: init,
        t: t,
        getTranslations: getTranslations,
        getLanguage: getLanguage,
        getSupportedLanguages: getSupportedLanguages,
        getDefaultLanguage: getDefaultLanguage,
        setLanguage: setLanguage,
        isRTL: isRTL,
        updateUI: updateUI,
        DEFAULT_LANGUAGE: DEFAULT_LANGUAGE,
        SUPPORTED_LANGUAGES: SUPPORTED_LANGUAGES
    };
}));
