/**
 * Search Routes V2 (Phase 15.3)
 * Additive API — does not replace /api/search v1 routes.
 */
const { Router } = require('express');
const { auth } = require('../../middleware/legacy-auth');
const searchEngine = require('../../search/search-engine');
const rankingEngine = require('../../search/ranking-engine');
const geoSearch = require('../../location/geo-search');
const searchAnalytics = require('../../search/search-analytics');
const intelligenceService = require('../../marketplace/intelligence-service');
const discoverySeo = require('../../seo/discovery-seo');
const recommendationService = require('../../ai/recommendation-service');

const router = Router();

router.get('/search/v2', (req, res) => {
    try {
        const q = (req.query.q || '').toString().trim();
        if (!q) return res.json({ success: true, query: '', results: [], total: 0 });

        const searchResult = searchEngine.searchAds(q, {
            userId: req.user?.id,
            sessionId: req.query.session_id,
            language: req.query.lang || 'en',
            limit: parseInt(req.query.limit, 10) || 20,
            offset: parseInt(req.query.offset, 10) || 0,
            country: req.query.country,
            city: req.query.city,
            category: req.query.category
        });

        const ranked = rankingEngine.rankResults(
            searchResult.results.map(r => ({ ad: r, searchScore: r.searchScore })),
            {
                latitude: req.query.lat ? parseFloat(req.query.lat) : null,
                longitude: req.query.lng ? parseFloat(req.query.lng) : null
            }
        );

        searchAnalytics.recordSearchMetric(q, { resultsCount: searchResult.total });

        const seo = discoverySeo.buildSearchLandingPage(q, searchResult.total);

        res.json({
            success: true,
            ...searchResult,
            results: ranked,
            seo
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/suggestions', (req, res) => {
    try {
        const suggestions = searchEngine.getSuggestions(req.query.q, parseInt(req.query.limit, 10) || 10);
        res.json({ success: true, suggestions });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/trending', (req, res) => {
    try {
        const trending = searchAnalytics.getTrendingKeywords(parseInt(req.query.limit, 10) || 20);
        const seo = discoverySeo.buildTrendingLandingPage(trending);
        res.json({ success: true, trending, seo });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/nearby', (req, res) => {
    try {
        const lat = parseFloat(req.query.lat);
        const lng = parseFloat(req.query.lng);
        if (Number.isNaN(lat) || Number.isNaN(lng)) {
            return res.status(400).json({ success: false, error: 'lat and lng required' });
        }
        const radius = parseFloat(req.query.radius) || 25;
        const type = req.query.type || 'ads';
        const opts = {
            limit: parseInt(req.query.limit, 10) || 20,
            country: req.query.country,
            city: req.query.city,
            region: req.query.region
        };

        const results = type === 'stores'
            ? geoSearch.searchNearbyStores(lat, lng, radius, opts)
            : geoSearch.searchNearbyAds(lat, lng, radius, opts);

        res.json({ success: true, type, lat, lng, radius_km: radius, results });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/intelligence', auth, (req, res) => {
    try {
        const isAdmin = req.user.role === 'admin';
        const data = isAdmin
            ? intelligenceService.getAdminDashboard()
            : intelligenceService.getSellerInsights(req.user.id);
        res.json({ success: true, intelligence: data });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/history', auth, (req, res) => {
    try {
        const history = searchEngine.getSearchHistory(req.user.id, parseInt(req.query.limit, 10) || 50);
        const recent = searchEngine.getRecentSearches(req.user.id, null, 10);
        res.json({ success: true, history, recent });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/search/recommendations', auth, async (req, res) => {
    try {
        const query = req.query.q || '';
        const sessionId = req.query.session_id || `session-${req.user.id}`;
        const hybrid = await recommendationService.getHybridRecommendations(req.user.id, {
            query, sessionId, limit: parseInt(req.query.limit, 10) || 8
        });
        res.json({ success: true, recommendations: hybrid });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
