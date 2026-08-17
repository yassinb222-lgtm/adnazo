// ============================================================
// Subscription & Monetization Routes (Phase 8.14)
// Extracted from server.js.
//
// Uses the shared helpers from src/utils/subscription-helpers.js
// (getUserSubscription, getFreePlan, checkAdLimit) — no duplicate
// helper logic.
//
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth, requireRole } = require('../../middleware/legacy-auth');
const pool = require('../../../db');
const { getUserSubscription, getFreePlan } = require('../../utils/subscription-helpers');
const subscriptionMonetizationService = require('../../../subscription-monetization-service');
const {
    initiateCheckout,
    initiateRenewal,
    activateFreePlan,
    SubscriptionCheckoutError
} = require('../../payments/subscription-checkout');

function resolveBillingCycle(body = {}) {
    return (body.billing_cycle || body.billingCycle || 'monthly').toString().toLowerCase();
}

function resolveProvider(body = {}) {
    return body.provider || body.payment_method || 'stripe';
}

function rejectClientIdentityOverride(body = {}) {
    if (body.user_id != null || body.userId != null || body.account_id != null || body.owner_id != null) {
        const err = new Error('Client cannot override user identity');
        err.code = 'IDENTITY_OVERRIDE_REJECTED';
        throw err;
    }
}

function mapCheckoutError(err, res) {
    if (err instanceof SubscriptionCheckoutError) {
        const code = err.code || 'CHECKOUT_ERROR';
        const statusByCode = {
            PLAN_NOT_FOUND: 404,
            INVALID_PLAN: 400,
            INVALID_PROVIDER: 400,
            INVALID_SUBSCRIPTION: 400,
            INVALID_SUBSCRIPTION_STATE: 400,
            FREE_PLAN: 400,
            NOT_FREE_PLAN: 400,
            UNAUTHORIZED: 401,
            OWNERSHIP_MISMATCH: 403,
            PAYMENT_NOT_FOUND: 404,
            PROVIDER_UNAVAILABLE: 502
        };
        const status = statusByCode[code] || 400;
        return res.status(status).json({ message: err.message, code });
    }
    if (err.code === 'IDENTITY_OVERRIDE_REJECTED') {
        return res.status(400).json({ message: err.message, code: err.code });
    }
    return res.status(500).json({ error: err.message });
}

// ===== Plan Routes =====

// GET /api/plans - Get all subscription plans (subscription-monetization-service)
router.get("/plans", async (req, res) => {
    try {
        const plans = subscriptionMonetizationService.getPlans();
        res.json(plans);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/subscription/plans - Get all subscription plans (raw)
router.get("/subscription/plans", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM subscription_plans ORDER BY id ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Subscription Status / My Subscription =====

// GET /api/subscription/my - Get current user's subscription
router.get("/subscription/my", auth, async (req, res) => {
    try {
        const subscription = await getUserSubscription(req.user.id);
        if (!subscription) {
            const freePlan = await getFreePlan();
            return res.json({ subscription: null, plan: freePlan, is_free: true });
        }
        res.json({
            subscription,
            plan: subscription,
            is_free: subscription.plan_name === 'Free'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/my-subscription - Get current user's subscription (simplified)
router.get("/my-subscription", auth, async (req, res) => {
    try {
        const subscription = await getUserSubscription(req.user.id);
        if (!subscription) {
            const freePlan = await getFreePlan();
            return res.json({ subscription: null, plan: freePlan, is_free: true });
        }
        res.json({
            subscription,
            plan: subscription,
            is_free: subscription.plan_name === 'Free'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/subscriptions/my-plan - Get current user's plan (subscription-monetization-service)
router.get("/subscriptions/my-plan", auth, async (req, res) => {
    try {
        const plan = subscriptionMonetizationService.getMyPlan(req.user.id);
        res.json(plan);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Subscription Usage =====

// GET /api/subscription/usage - Get user's subscription usage and limits
router.get("/subscription/usage", auth, async (req, res) => {
    try {
        const subscription = await getUserSubscription(req.user.id);
        const freePlan = await getFreePlan();
        const plan = subscription || freePlan;

        const adsCount = await pool.query(
            "SELECT COUNT(*) AS count FROM ads WHERE advertiser_id = $1 AND is_archived = false",
            [req.user.id]
        );

        const maxAds = plan.max_ads === -1 || plan.max_ads === 999999 || plan.max_ads === 1000 ? Infinity : plan.max_ads;
        const maxImages = plan.max_images === -1 || plan.max_images === 999999 ? Infinity : plan.max_images;

        res.json({
            plan: {
                name: plan.plan_name || plan.name,
                price: plan.price,
                max_ads: maxAds,
                max_images: maxImages,
                featured_ads: plan.featured_ads,
                analytics_access: plan.analytics_access,
                priority_support: plan.priority_support
            },
            usage: {
                ads: adsCount.rows[0].count,
                ads_remaining: maxAds === Infinity ? Infinity : Math.max(0, maxAds - adsCount.rows[0].count)
            },
            can_create_ad: maxAds === Infinity || adsCount.rows[0].count < maxAds
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Subscription Management (subscription-monetization-service) =====

// POST /api/subscribe — LEGACY disabled (D2 Step 9.9)
router.post("/subscribe", auth, (req, res) => {
    return res.status(410).json({
        message: 'Legacy subscribe endpoint disabled. Use POST /api/subscriptions/create with provider confirmation.',
        code: 'LEGACY_SUBSCRIBE_DISABLED',
        canonical: '/api/subscriptions/create'
    });
});

// POST /api/subscriptions/create - Create a subscription (canonical checkout)
router.post("/subscriptions/create", auth, async (req, res) => {
    try {
        rejectClientIdentityOverride(req.body || {});
        const { plan_id, payment_method, provider, billing_cycle, billingCycle } = req.body;
        if (!plan_id) {
            return res.status(400).json({ message: "plan_id is required" });
        }

        const planResult = await pool.query(
            "SELECT * FROM subscription_plans WHERE id = $1 AND (is_active = 1 OR is_active = true)",
            [plan_id]
        );
        if (planResult.rows.length === 0) {
            return res.status(404).json({ message: "Plan not found" });
        }
        const plan = planResult.rows[0];
        const amount = Number(plan.price);

        if (amount === 0) {
            const result = await activateFreePlan({ userId: req.user.id, planId: plan_id });
            return res.status(201).json({
                subscription: result.subscription,
                plan: result.plan,
                message: `Subscribed to ${result.plan.name || 'Free'} plan successfully`,
                requires_payment: false,
                subscription_status: 'active',
                free: true
            });
        }

        const result = await initiateCheckout({
            userId: req.user.id,
            planId: plan_id,
            provider: resolveProvider(req.body),
            billingCycle: resolveBillingCycle({ billing_cycle, billingCycle }),
            paymentMethod: payment_method || resolveProvider(req.body),
            metadata: {
                returnUrl: req.body.return_url || req.body.returnUrl,
                cancelUrl: req.body.cancel_url || req.body.cancelUrl,
                coupon_code: req.body.coupon_code
            }
        });

        return res.status(201).json({
            subscription: result.subscription,
            plan: result.plan,
            payment: result.payment,
            message: `Checkout created for ${plan.name}. Complete payment to activate your subscription.`,
            requires_payment: true,
            payment_status: result.payment.payment_status,
            subscription_status: result.subscription.status,
            transaction_id: result.payment.transaction_id,
            checkout_url: result.checkout_url,
            client_secret: result.client_secret
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// POST /api/subscriptions/renew - Renew a subscription (pending payment only)
router.post("/subscriptions/renew", auth, async (req, res) => {
    try {
        rejectClientIdentityOverride(req.body || {});
        const currentSub = await pool.query(
            `SELECT s.*, sp.name AS plan_name, sp.price, sp.billing_cycle
             FROM subscriptions s
             JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE s.user_id = $1 AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1`,
            [req.user.id]
        );

        if (currentSub.rows.length === 0) {
            return res.status(404).json({ message: "No active subscription found to renew" });
        }

        const sub = currentSub.rows[0];
        if (sub.plan_name === 'Free' || Number(sub.price) === 0) {
            return res.status(400).json({ message: "Cannot renew free plan. Please upgrade first." });
        }

        const result = await initiateRenewal({
            userId: req.user.id,
            subscriptionId: sub.id,
            provider: resolveProvider(req.body),
            billingCycle: resolveBillingCycle(req.body) || sub.billing_cycle || 'monthly',
            paymentMethod: req.body.payment_method || resolveProvider(req.body),
            metadata: {
                returnUrl: req.body.return_url || req.body.returnUrl,
                cancelUrl: req.body.cancel_url || req.body.cancelUrl
            }
        });

        return res.status(201).json({
            subscription: result.subscription,
            plan: result.plan,
            payment: result.payment,
            message: `Renewal checkout created for ${sub.plan_name}. Complete payment to extend your subscription.`,
            requires_payment: true,
            payment_status: result.payment.payment_status,
            subscription_status: result.subscription.status,
            transaction_id: result.payment.transaction_id,
            renewal: true,
            checkout_url: result.checkout_url,
            client_secret: result.client_secret
        });
    } catch (err) {
        if (err.code === 'IDENTITY_OVERRIDE_REJECTED') {
            return res.status(400).json({ message: err.message, code: err.code });
        }
        return mapCheckoutError(err, res);
    }
});

// POST /api/subscriptions/cancel - Cancel a subscription
router.post("/subscriptions/cancel", auth, async (req, res) => {
    try {
        const result = subscriptionMonetizationService.cancelSubscription(req.user.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Subscription Payment History & Invoices =====

// GET /api/payments/history - Get user's payment history
router.get("/payments/history", auth, async (req, res) => {
    try {
        const payments = subscriptionMonetizationService.getPaymentHistory(req.user.id);
        res.json(payments);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/invoices - Get user's invoices
router.get("/invoices", auth, async (req, res) => {
    try {
        const invoices = subscriptionMonetizationService.getInvoices(req.user.id);
        res.json(invoices);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Subscription Analytics / Admin Revenue =====

// GET /api/admin/revenue - Admin revenue dashboard
router.get("/admin/revenue", auth, requireRole("admin"), async (req, res) => {
    try {
        const revenue = subscriptionMonetizationService.getAdminRevenue();
        res.json(revenue);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;