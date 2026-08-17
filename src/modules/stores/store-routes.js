/**
 * Store Routes (Phase 15.1)
 */
const { Router } = require('express');
const { auth } = require('../../middleware/legacy-auth');
const storeService = require('../../stores/store-service');
const inventoryService = require('../../inventory/inventory-service');
const featuredEngine = require('../../marketplace/featured-engine');
const storeAnalytics = require('../../stores/store-analytics');
const sellerPlans = require('../../stores/seller-subscription-plans');
const sellerMarketplaceFinancial = require('../../payments/seller-marketplace-financial-service');
const eventTracker = require('../../analytics/event-tracker');

const router = Router();

router.get('/stores', (req, res) => {
    try {
        const stores = storeService.listStores({
            limit: parseInt(req.query.limit, 10) || 50,
            offset: parseInt(req.query.offset, 10) || 0,
            ownerId: req.query.owner_id ? parseInt(req.query.owner_id, 10) : null
        });
        res.json({ success: true, stores });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/stores/slug/:slug', (req, res) => {
    try {
        const store = storeService.getStoreBySlug(req.params.slug);
        if (!store) return res.status(404).json({ success: false, error: 'Store not found' });
        eventTracker.trackStoreVisit(store.id, req.user?.id, { slug: store.slug });
        storeAnalytics.trackMetric(store.id, 'views');
        res.json({ success: true, store });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/stores/:id', (req, res) => {
    try {
        const param = req.params.id;
        let store;
        if (/^\d+$/.test(param)) {
            store = storeService.getStoreById(parseInt(param, 10));
        } else {
            store = storeService.getStoreBySlug(param);
        }
        if (!store) return res.status(404).json({ success: false, error: 'Store not found' });
        res.json({ success: true, store });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/stores', auth, (req, res) => {
    try {
        const store = storeService.createStore(req.user.id, req.body);
        eventTracker.trackStoreCreated(store.id, req.user.id);
        res.status(201).json({ success: true, store });
    } catch (err) {
        res.status(err.message.includes('requires') ? 403 : 400).json({ success: false, error: err.message });
    }
});

router.put('/stores/:id', auth, (req, res) => {
    try {
        const store = storeService.updateStore(parseInt(req.params.id, 10), req.user.id, req.body);
        res.json({ success: true, store });
    } catch (err) {
        const code = err.message === 'Forbidden' ? 403 : err.message === 'Store not found' ? 404 : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.get('/stores/:id/inventory', (req, res) => {
    try {
        const items = inventoryService.listByStore(parseInt(req.params.id, 10));
        res.json({ success: true, inventory: items });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/stores/:id/inventory', auth, (req, res) => {
    try {
        const store = storeService.getStoreById(parseInt(req.params.id, 10));
        if (!store || store.owner_id !== req.user.id) {
            return res.status(403).json({ success: false, error: 'Forbidden' });
        }
        const item = inventoryService.createItem(store.id, { ...req.body, actor_id: req.user.id });
        res.status(201).json({ success: true, item });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/stores/:id/analytics', auth, (req, res) => {
    try {
        const storeId = parseInt(req.params.id, 10);
        const store = storeService.getStoreById(storeId);
        if (!store) return res.status(404).json({ success: false, error: 'Store not found' });
        if (store.owner_id !== req.user.id) {
            return res.status(403).json({ success: false, error: 'Forbidden' });
        }
        const metrics = storeAnalytics.getStoreMetrics(storeId, req.user.id);
        res.json({ success: true, analytics: metrics });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/seller/plans', (req, res) => {
    res.json({ success: true, plans: sellerPlans.getAllPlans() });
});

router.get('/seller/subscription', auth, (req, res) => {
    const sub = sellerPlans.getUserSellerSubscription(req.user.id);
    res.json({ success: true, subscription: sub });
});

router.post('/seller/subscription', auth, async (req, res) => {
    try {
        const body = req.body || {};
        sellerMarketplaceFinancial.assertNoClientCompletion(body);
        if (body.user_id != null || body.userId != null || body.account_id != null || body.owner_id != null) {
            return res.status(400).json({ success: false, error: 'Client cannot override user identity' });
        }
        const result = await sellerMarketplaceFinancial.initiateSellerPlanPurchase({
            userId: req.user.id,
            tier: body.plan_tier || body.tier || 'Free',
            metadata: body.metadata
        });
        if (result.free) {
            eventTracker.trackSubscriptionUpgrade(req.user.id, result.subscription.id, null, { plan: result.subscription.plan_tier });
            return res.json({ success: true, subscription: result.subscription, requires_payment: false, free: true });
        }
        return res.status(201).json({ success: true, ...result });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/seller/subscription/confirm', auth, async (req, res) => {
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
        const result = await sellerMarketplaceFinancial.confirmSellerPlanPurchase({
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
        if (result.subscription) {
            eventTracker.trackSubscriptionUpgrade(req.user.id, result.subscription.id, null, { plan: result.subscription.plan_tier });
        }
        return res.json({ success: true, ...result });
    } catch (err) {
        const code = err.message === 'Payment not found' ? 404
            : err.message.includes('ownership') ? 403
            : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.post('/stores/:id/featured', auth, (req, res) => {
    try {
        const featured = featuredEngine.createFeatured({
            storeId: parseInt(req.params.id, 10),
            adId: req.body.ad_id,
            listingType: req.body.listing_type || 'featured',
            durationDays: req.body.duration_days || 7,
            ownerId: req.user.id
        });
        eventTracker.trackFeaturedPurchase(parseInt(req.params.id, 10), req.user.id, { type: featured.listing_type });
        res.status(201).json({ success: true, featured });
    } catch (err) {
        const code = err.message === 'Forbidden' ? 403 : 400;
        res.status(code).json({ success: false, error: err.message });
    }
});

router.get('/featured', (req, res) => {
    const featured = featuredEngine.getActiveFeatured(
        req.query.store_id ? parseInt(req.query.store_id, 10) : null
    );
    res.json({ success: true, featured });
});

module.exports = router;
