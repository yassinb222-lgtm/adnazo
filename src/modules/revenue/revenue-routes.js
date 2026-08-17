/**
 * Admin Revenue Dashboard Routes (Phase 15.4)
 */
const { Router } = require('express');
const { auth, requireAdmin } = require('../../middleware/auth');
const revenueAnalytics = require('../../revenue/revenue-analytics');
const campaignManager = require('../../advertising/campaign-manager');
const sellerMarketplaceFinancial = require('../../payments/seller-marketplace-financial-service');
const aiPromotions = require('../../ai/promotion-recommendations');

const router = Router();

router.get('/revenue/overview', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 30;
        res.json({ success: true, overview: revenueAnalytics.getOverview(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/revenue/subscriptions', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 30;
        res.json({ success: true, revenue: revenueAnalytics.getSubscriptionRevenue(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/revenue/advertising', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 30;
        res.json({ success: true, revenue: revenueAnalytics.getAdvertisingRevenue(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/revenue/promotions', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 30;
        res.json({ success: true, revenue: revenueAnalytics.getPromotionRevenue(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/revenue/ltv', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 90;
        res.json({ success: true, ltv: revenueAnalytics.calculateLTV(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/revenue/cac', auth, requireAdmin, (req, res) => {
    try {
        const days = parseInt(req.query.days, 10) || 90;
        res.json({ success: true, cac: revenueAnalytics.calculateCAC(days) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/campaigns', auth, (req, res) => {
    try {
        const campaign = campaignManager.createCampaign(req.user.id, req.body);
        res.status(201).json({ success: true, campaign });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/campaigns', auth, (req, res) => {
    try {
        const campaigns = campaignManager.listCampaigns(req.user.id, { status: req.query.status });
        res.json({ success: true, campaigns });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.put('/campaigns/:id/pause', auth, (req, res) => {
    try {
        const campaign = campaignManager.pauseCampaign(parseInt(req.params.id, 10), req.user.id);
        res.json({ success: true, campaign });
    } catch (err) {
        res.status(err.message === 'Forbidden' ? 403 : 400).json({ success: false, error: err.message });
    }
});

router.put('/campaigns/:id/resume', auth, (req, res) => {
    try {
        const campaign = campaignManager.resumeCampaign(parseInt(req.params.id, 10), req.user.id);
        res.json({ success: true, campaign });
    } catch (err) {
        res.status(err.message === 'Forbidden' ? 403 : 400).json({ success: false, error: err.message });
    }
});

router.post('/promotions/purchase', auth, async (req, res) => {
    try {
        const body = req.body || {};
        sellerMarketplaceFinancial.assertNoClientCompletion(body);
        if (body.user_id != null || body.userId != null || body.owner_id != null) {
            return res.status(400).json({ success: false, error: 'Client cannot override user identity' });
        }
        const result = await sellerMarketplaceFinancial.initiatePromotionPurchase({
            userId: req.user.id,
            storeId: parseInt(body.store_id, 10),
            promotionType: body.promotion_type,
            metadata: body.metadata
        });
        res.status(201).json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/promotions/purchase/confirm', auth, async (req, res) => {
    try {
        const body = req.body || {};
        sellerMarketplaceFinancial.assertNoClientCompletion(body);
        if (body.user_id != null || body.userId != null) {
            return res.status(400).json({ success: false, error: 'Client cannot override user identity' });
        }
        const paymentId = body.payment_id || body.paymentId;
        if (!paymentId) {
            return res.status(400).json({ success: false, error: 'payment_id required' });
        }
        const result = await sellerMarketplaceFinancial.confirmPromotionPurchase({
            userId: req.user.id,
            paymentId
        });
        if (result.reason === 'provider_unavailable') {
            return res.status(503).json({ success: false, error: result.message, status: 'pending' });
        }
        if (result.status === 'failed') {
            return res.status(402).json({ success: false, ...result });
        }
        if (!result.success) {
            return res.status(202).json({ success: false, ...result });
        }
        res.json({ success: true, ...result });
    } catch (err) {
        const code = err.message === 'Payment not found' ? 404
            : err.message.includes('forbidden') || err.message.includes('ownership') ? 403
            : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.get('/promotions/ai-recommendations', auth, (req, res) => {
    try {
        const recs = aiPromotions.getFullRecommendations(req.user.id, {
            storeId: req.query.store_id ? parseInt(req.query.store_id, 10) : null,
            category: req.query.category
        });
        res.json({ success: true, recommendations: recs });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;
