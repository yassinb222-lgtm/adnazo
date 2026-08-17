/**
 * Translations / i18n Routes
 *
 * Extracted from server.js (Phase 7.2 — Low-Risk Extraction).
 * Public i18n endpoints that depend only on `pool` and the translations util.
 * Preserves the exact contracts previously served by the inline server.js
 * implementations, including all translation keys.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { t, getTranslations, getSupportedLanguages, getDefaultLanguage } = require('../../translations');

const router = Router();

// ===== Translations / i18n API =====

// GET /api/translations - Get all UI translations for a given language
// If authenticated, uses the user's language preference from the `language` column.
// Otherwise, falls back to the `lang` query parameter or the default language ('ar').
router.get("/translations", async (req, res) => {
    try {
        let lang = req.query.lang || getDefaultLanguage();

        // If authenticated, use the user's preferred language
        if (req.user && req.user.language) {
            lang = req.user.language;
        } else if (req.user && req.user.id) {
            // Fetch user's language from the database
            const userResult = await pool.query(
                "SELECT language FROM users WHERE id = $1",
                [req.user.id]
            );
            if (userResult.rows.length > 0 && userResult.rows[0].language) {
                lang = userResult.rows[0].language;
            }
        }

        // Validate language
        if (!getSupportedLanguages().includes(lang)) {
            lang = getDefaultLanguage();
        }

        res.json({
            language: lang,
            supported_languages: getSupportedLanguages(),
            default_language: getDefaultLanguage(),
            translations: getTranslations(lang)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/translations/:key - Get a single translation
router.get("/translations/:key", async (req, res) => {
    try {
        let lang = req.query.lang || getDefaultLanguage();

        if (req.user && req.user.language) {
            lang = req.user.language;
        } else if (req.user && req.user.id) {
            const userResult = await pool.query(
                "SELECT language FROM users WHERE id = $1",
                [req.user.id]
            );
            if (userResult.rows.length > 0 && userResult.rows[0].language) {
                lang = userResult.rows[0].language;
            }
        }

        if (!getSupportedLanguages().includes(lang)) {
            lang = getDefaultLanguage();
        }

        const translation = t(req.params.key, lang);
        res.json({ key: req.params.key, language: lang, translation });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;