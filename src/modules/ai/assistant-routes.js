/**
 * AI Marketplace Assistant Routes (Phase 15.6)
 */
const { Router } = require('express');
const { auth } = require('../../middleware/auth');
const marketplaceAssistant = require('../../ai/marketplace-assistant');
const listingOptimizer = require('../../ai/listing-optimizer');
const discoveryAssistant = require('../../ai/discovery-assistant');
const sellerInsights = require('../../ai/seller-insights');
const personalShopper = require('../../ai/personal-shopper');
const marketplaceChatbot = require('../../chat/marketplace-chatbot');
const aiGovernance = require('../../ai/ai-governance');

const router = Router();

router.get('/assistant/capabilities', (req, res) => {
    try {
        const locale = req.query.locale || 'en';
        res.json({ success: true, ...marketplaceAssistant.getAssistantCapabilities(locale) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/assistant/query', auth, async (req, res) => {
    try {
        const result = await marketplaceAssistant.processAssistantQuery(req.user.id, req.body.message, {
            locale: req.body.locale,
            adId: req.body.ad_id,
            sessionId: req.body.session_id,
            limit: req.body.limit,
            budget: req.body.budget
        });
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/assistant/search', auth, (req, res) => {
    try {
        const results = marketplaceAssistant.naturalLanguageSearch(req.body.query, {
            userId: req.user.id,
            locale: req.body.locale,
            ...req.body.filters
        });
        res.json({ success: true, ...results });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/assistant/listing/optimize', auth, (req, res) => {
    try {
        const adId = parseInt(req.body.ad_id, 10);
        const result = listingOptimizer.optimizeListing(adId, req.user.id);
        res.json({ success: true, optimization: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/assistant/listing/:adId/score', auth, (req, res) => {
    try {
        const score = listingOptimizer.getListingScore(parseInt(req.params.adId, 10));
        res.json({ success: true, score });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/assistant/discovery', auth, async (req, res) => {
    try {
        const result = await discoveryAssistant.conversationalSearch(req.body.message, {
            userId: req.user.id,
            locale: req.body.locale,
            limit: req.body.limit
        });
        res.json({ success: true, discovery: result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/assistant/discovery/similar/:adId', auth, async (req, res) => {
    try {
        const result = await discoveryAssistant.findSimilarProducts(parseInt(req.params.adId, 10));
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/assistant/seller/insights', auth, (req, res) => {
    try {
        res.json({ success: true, insights: sellerInsights.getSellerInsights(req.user.id) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/assistant/shopper/recommendations', auth, async (req, res) => {
    try {
        const result = await personalShopper.getPersonalizedRecommendations(req.user.id, parseInt(req.query.limit, 10) || 10);
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/assistant/shopper/budget', auth, (req, res) => {
    try {
        res.json({ success: true, ...personalShopper.getBudgetSuggestions(req.user.id, req.body.budget) });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/assistant/chat', auth, async (req, res) => {
    try {
        const result = await marketplaceChatbot.processMessage(req.user.id, req.body.message, {
            sessionId: req.body.session_id,
            locale: req.body.locale,
            adId: req.body.ad_id,
            role: req.body.role || 'buyer'
        });
        res.json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/assistant/chat/sessions', auth, (req, res) => {
    try {
        res.json({ success: true, sessions: marketplaceChatbot.getSessions(req.user.id) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/assistant/chat/sessions/:id/messages', auth, (req, res) => {
    try {
        res.json({
            success: true,
            messages: marketplaceChatbot.getMessages(parseInt(req.params.id, 10), req.user.id)
        });
    } catch (err) {
        res.status(403).json({ success: false, error: err.message });
    }
});

router.get('/assistant/governance/usage', auth, (req, res) => {
    try {
        res.json({ success: true, usage: aiGovernance.getUsageStats(req.user.id) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
