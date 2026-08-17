/**
 * Localization Admin Routes (Phase 15.5)
 */
const { Router } = require('express');
const { auth, requireAdmin } = require('../../middleware/auth');
const localizationService = require('../../localization/localization-service');
const translationManager = require('../../localization/translation-manager');
const currencyService = require('../../payments/currency-service');
const globalRegions = require('../../location/global-regions');
const taxEngine = require('../../compliance/tax-engine');
const globalSeo = require('../../seo/global-seo');

const router = Router();

router.get('/admin/localization/languages', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, languages: localizationService.getSupportedLanguages() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.put('/admin/localization/languages/:code/default', auth, requireAdmin, (req, res) => {
    try {
        const config = localizationService.getLocaleConfig(req.params.code);
        res.json({ success: true, locale: config });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/admin/localization/currencies', auth, requireAdmin, (req, res) => {
    try {
        res.json({
            success: true,
            currencies: currencyService.getSupportedCurrencies(),
            rates: currencyService.getExchangeRates()
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/admin/localization/currencies/sync', auth, requireAdmin, (req, res) => {
    try {
        const result = currencyService.syncExchangeRates(req.body.rates);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/admin/localization/translations', auth, requireAdmin, (req, res) => {
    try {
        const locale = req.query.locale || null;
        const missing = req.query.missing === 'true'
            ? translationManager.findMissingTranslations(req.query.source || 'en')
            : [];
        res.json({
            success: true,
            translations: translationManager.listTranslations({ locale, limit: parseInt(req.query.limit, 10) || 100 }),
            missing_count: missing.length,
            missing: missing.slice(0, 50)
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/admin/localization/translations', auth, requireAdmin, (req, res) => {
    try {
        const { namespace = 'app', key, locale, value } = req.body;
        const record = translationManager.upsertTranslation(namespace, key, locale, value);
        res.status(201).json({ success: true, translation: record });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/admin/localization/regions', auth, requireAdmin, (req, res) => {
    try {
        res.json({
            success: true,
            statistics: globalRegions.getRegionStatistics(),
            continents: globalRegions.getContinents(),
            countries: globalRegions.getCountries({ continent: req.query.continent || null })
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/admin/localization/tax-report', auth, requireAdmin, (req, res) => {
    try {
        res.json({
            success: true,
            report: taxEngine.generateTaxReport({
                countryCode: req.query.country || null,
                days: parseInt(req.query.days, 10) || 30
            })
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/admin/localization/seo/sitemap', auth, requireAdmin, (req, res) => {
    try {
        const entries = globalSeo.generateMultilingualSitemap();
        res.json({ success: true, entries, xml: globalSeo.renderSitemapXml(entries) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/localization/locale', (req, res) => {
    try {
        const locale = localizationService.detectLocale({
            acceptLanguage: req.headers['accept-language'],
            userLanguage: req.user?.language,
            countryCode: req.query.country
        });
        res.json({ success: true, ...localizationService.getLocaleConfig(locale) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/localization/translations/:locale', (req, res) => {
    try {
        res.json({
            success: true,
            locale: req.params.locale,
            translations: localizationService.getTranslationsForLocale(req.params.locale)
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/localization/switch', auth, (req, res) => {
    try {
        const result = localizationService.switchLanguage(req.user.id, req.body.locale, req.body.context);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/localization/currencies', (req, res) => {
    try {
        res.json({ success: true, currencies: currencyService.getSupportedCurrencies() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/localization/convert', (req, res) => {
    try {
        const { amount, from, to } = req.body;
        res.json({ success: true, conversion: currencyService.convert(amount, from, to) });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/localization/regions', (req, res) => {
    try {
        res.json({
            success: true,
            continents: globalRegions.getContinents(),
            countries: globalRegions.getCountries({ continent: req.query.continent || null })
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/localization/tax/calculate', (req, res) => {
    try {
        const result = taxEngine.calculateTax(req.body.amount, {
            countryCode: req.body.country_code,
            regionCode: req.body.region_code,
            isDigital: req.body.is_digital
        });
        res.json({ success: true, tax: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

module.exports = router;
