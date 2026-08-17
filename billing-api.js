const express = require("express");
const crypto = require("crypto");
const pool = require("./db");
const { auth, requireRole } = require("./src/middleware/legacy-auth");
const {
    initiateCheckout,
    initiateRenewal,
    activateFreePlan,
    SubscriptionCheckoutError
} = require("./src/payments/subscription-checkout");

const router = express.Router();
const requireAdmin = [auth, requireRole("admin")];
// ===== Supported Payment Providers =====
const PAYMENT_PROVIDERS = {
    stripe: { name: "Stripe", enabled: true },
    paypal: { name: "PayPal", enabled: true },
    visa: { name: "Visa", enabled: true },
    mastercard: { name: "Mastercard", enabled: true },
    apple_pay: { name: "Apple Pay", enabled: true },
    google_pay: { name: "Google Pay", enabled: true }
};

// ===== Billing Cycles =====
const BILLING_CYCLES = {
    monthly: { months: 1, label: "Monthly" },
    quarterly: { months: 3, label: "Quarterly" },
    yearly: { months: 12, label: "Yearly" }
};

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
        return res.status(statusByCode[code] || 400).json({ error: err.message, code });
    }
    return res.status(500).json({ error: err.message });
}

async function createSubscriptionCheckout(req, res, { planId, billingCycle, paymentMethod, couponCode, upgrade = false }) {
    const userId = req.user.id;
    if (!planId) return res.status(400).json({ error: "plan_id is required" });
    const planResult = await pool.query(
        "SELECT * FROM subscription_plans WHERE id = $1 AND (is_active = 1 OR is_active = true)",
        [planId]
    );
    if (planResult.rows.length === 0) return res.status(404).json({ error: "Plan not found" });
    const plan = planResult.rows[0];
    const amount = Number(plan.price);

    if (amount === 0) {
        const result = await activateFreePlan({ userId, planId });
        return res.status(201).json({
            message: `Subscribed to ${result.plan.name || 'Free'} plan successfully`,
            subscription: result.subscription,
            plan: result.plan,
            requires_payment: false,
            subscription_status: 'active',
            free: true
        });
    }

    const result = await initiateCheckout({
        userId,
        planId,
        provider: paymentMethod || 'stripe',
        billingCycle: billingCycle || 'monthly',
        paymentMethod: paymentMethod || 'stripe',
        metadata: {
            coupon_code: couponCode,
            upgrade: upgrade ? 'true' : undefined,
            returnUrl: req.body.return_url || req.body.returnUrl,
            cancelUrl: req.body.cancel_url || req.body.cancelUrl
        }
    });

    return res.status(201).json({
        message: upgrade
            ? `Upgrade checkout created for ${plan.name}. Complete payment to activate.`
            : `Checkout created for ${plan.name}. Complete payment to activate your subscription.`,
        subscription: result.subscription,
        plan: result.plan,
        payment: result.payment,
        requires_payment: true,
        payment_status: result.payment.payment_status,
        subscription_status: result.subscription.status,
        transaction_id: result.payment.transaction_id,
        checkout_url: result.checkout_url,
        client_secret: result.client_secret
    });
}

// ===== Helper Functions =====

function generateToken() {
    return crypto.randomBytes(32).toString("hex");
}

function calculateAmount(planPrice, cycle) {
    const multiplier = BILLING_CYCLES[cycle]?.months || 1;
    return Math.round((planPrice * multiplier) * 100) / 100;
}

function calculateNextBillingDate(cycle) {
    const months = BILLING_CYCLES[cycle]?.months || 1;
    const date = new Date();
    date.setMonth(date.getMonth() + months);
    return date.toISOString();
}

function generateInvoiceNumber() {
    return 'ADS-' +
        Date.now() +
        '-' +
        Math.floor(Math.random() * 100000);
}

async function logTransaction({ userId, transactionId, paymentId, provider, type, amount, currency, status, metadata, error }) {
    try {
        await pool.query(
            `INSERT INTO transaction_logs (user_id, transaction_id, payment_id, provider, transaction_type, amount, currency, status, metadata, error_message)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [userId, transactionId, paymentId, provider, type, amount, currency, status, metadata ? JSON.stringify(metadata) : null, error || null]
        );
    } catch (e) {
        console.error("Failed to log transaction:", e.message);
    }
}

async function recordWebhookEvent({ provider, eventType, eventId, payload, status = "pending", error }) {
    try {
        const existing = await pool.query("SELECT * FROM webhook_events WHERE event_id = $1", [eventId]);
        if (existing.rows.length > 0) {
            await pool.query(
                "UPDATE webhook_events SET status = $1, processed_at = CURRENT_TIMESTAMP, error_message = $2 WHERE event_id = $3",
                [status, error || null, eventId]
            );
            return existing.rows[0];
        }
        const result = await pool.query(
            `INSERT INTO webhook_events (provider, event_type, event_id, payload, status, error_message, processed_at)
             VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP) RETURNING *`,
            [provider, eventType, eventId, JSON.stringify(payload), status, error || null]
        );
        return result.rows[0];
    } catch (e) {
        console.error("Failed to record webhook:", e.message);
        return null;
    }
}

// ===== POST /api/billing/create-checkout =====
// D2 Step 8: delegates to canonical D1 initiateCheckout() via createSubscriptionCheckout()
router.post("/api/billing/create-checkout", auth, async (req, res) => {
    try {
        const { plan_id, billing_cycle = "monthly", payment_method = "stripe", coupon_code } = req.body;
        return await createSubscriptionCheckout(req, res, {
            planId: plan_id,
            billingCycle: billing_cycle,
            paymentMethod: payment_method,
            couponCode: coupon_code
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== POST /api/billing/webhook =====
// D1 Step 8: unsigned webhooks cannot activate subscriptions — use /api/payments/webhook/{provider}
router.post("/api/billing/webhook", async (req, res) => {
    try {
        const { provider, event_type = "payment.succeeded", event_id, data = {} } = req.body;

        if (!provider || !event_id) {
            return res.status(400).json({ error: "provider and event_id are required" });
        }

        const activationEvents = new Set([
            "payment.succeeded",
            "checkout.session.completed",
            "payment_intent.succeeded",
            "PAYMENT.CAPTURE.COMPLETED"
        ]);

        await recordWebhookEvent({
            provider,
            eventType: event_type,
            eventId: event_id,
            payload: req.body,
            status: activationEvents.has(event_type) ? "rejected" : "acknowledged",
            error: activationEvents.has(event_type)
                ? "Unsigned billing webhook cannot activate subscriptions (D1). Use verified /api/payments/webhook/{stripe,paypal,cmi}."
                : null
        });

        if (activationEvents.has(event_type)) {
            return res.status(403).json({
                error: "WEBHOOK_VERIFICATION_REQUIRED",
                message: "Subscription activation requires verified provider webhooks at /api/payments/webhook/{stripe,paypal,cmi}",
                received: true,
                activation: false,
                event_id,
                provider
            });
        }

        switch (event_type) {
            case "payment.failed":
                await recordWebhookEvent({
                    provider, eventType: event_type, eventId: event_id,
                    payload: req.body, status: "failed",
                    error: data?.error || "Payment failed"
                });
                return res.json({ received: true, status: "failed", activation: false });

            case "invoice.paid":
            case "customer.subscription.updated":
            default:
                await recordWebhookEvent({
                    provider, eventType: event_type, eventId: event_id,
                    payload: req.body, status: "completed"
                });
                return res.json({ received: true, status: "acknowledged", activation: false, eventType: event_type });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== GET /api/billing/history =====
router.get("/api/billing/history", auth, async (req, res) => {
    try {
        const userId = req.user.id;        const result = await pool.query(
            `SELECT p.*, sp.name AS plan_name,
                    CASE WHEN p.payment_status = 'completed' THEN 'success' ELSE p.payment_status END AS payment_status_label
             FROM payments p             LEFT JOIN subscriptions s ON s.id = p.subscription_id
             LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE p.user_id = $1
             ORDER BY p.created_at DESC
             LIMIT 50`,
            [userId]
        );

        const logs = await pool.query(
            `SELECT * FROM transaction_logs
             WHERE user_id = $1
             ORDER BY created_at DESC
             LIMIT 50`,
            [userId]
        );

        res.json({
            payments: result.rows,
            transaction_logs: logs.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== GET /api/billing/invoices =====
router.get("/api/billing/invoices", auth, async (req, res) => {
    try {
        const userId = req.user.id;        const result = await pool.query(
            `SELECT i.*, sp.name AS plan_name, sp.price AS plan_price
             FROM invoices i
             LEFT JOIN payments p ON p.id = i.payment_id
             LEFT JOIN subscriptions s ON s.id = p.subscription_id
             LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE i.user_id = $1             ORDER BY i.created_at DESC
             LIMIT 50`,
            [userId]
        );

        // Get invoice files if any
        const invoiceIds = result.rows.map(i => i.id);
        let invoiceFiles = [];
        if (invoiceIds.length > 0) {
            const placeholders = invoiceIds.map((_, i) => `$${i + 1}`).join(",");
            const fileResult = await pool.query(
                `SELECT * FROM invoice_files WHERE invoice_id IN (${placeholders})`,
                invoiceIds
            );
            invoiceFiles = fileResult.rows;
        }

        res.json({
            invoices: result.rows,
            invoice_files: invoiceFiles
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== GET /api/billing/subscription =====
router.get("/api/billing/subscription", auth, async (req, res) => {
    try {
        const userId = req.user.id;        const result = await pool.query(
            `SELECT s.*, sp.name AS plan_name, sp.price, sp.max_ads, sp.max_products,
                    sp.featured_ads, sp.priority_rank, sp.verification_included
             FROM subscriptions s
             JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE s.user_id = $1
             ORDER BY s.id DESC
             LIMIT 1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.json({ subscription: null, isFree: true, plan: null });
        }

        const subscription = result.rows[0];
        const isActive = subscription.status === "active";

        // Get next billing date
        let nextBillingDate = null;
        if (isActive && subscription.auto_renew) {
            const renewal = await pool.query(
                `SELECT scheduled_at FROM subscription_renewals
                 WHERE subscription_id = $1 AND status = 'scheduled'
                 ORDER BY id DESC LIMIT 1`,
                [subscription.id]
            );
            if (renewal.rows.length > 0) {
                nextBillingDate = renewal.rows[0].scheduled_at;
            } else {
                nextBillingDate = subscription.end_date;
            }
        }

        // Get saved payment methods
        const paymentMethods = await pool.query(
            `SELECT * FROM payment_methods WHERE user_id = $1 AND is_active = true`,
            [userId]
        );

        res.json({
            subscription: {
                ...subscription,
                nextBillingDate,
                isActive
            },
            isFree: subscription.plan_name === "Free",
            paymentMethods: paymentMethods.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// D2 Step 9.9: POST /api/billing/cancel shadowed by monetization-engine (registered earlier in server.js).
// Canonical cancel: POST /api/subscriptions/cancel

// ===== POST /api/billing/renew =====
router.post("/api/billing/renew", auth, async (req, res) => {
    try {
        const userId = req.user.id;        const { payment_method = "stripe", provider, billing_cycle } = req.body || {};

        const subscriptionResult = await pool.query(
            `SELECT s.*, sp.name AS plan_name, sp.price, sp.billing_cycle
             FROM subscriptions s
             JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE s.user_id = $1 AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1`,
            [userId]
        );

        if (subscriptionResult.rows.length === 0) {
            return res.status(404).json({ error: "No active subscription found" });
        }

        const sub = subscriptionResult.rows[0];
        if (sub.plan_name === "Free" || Number(sub.price) === 0) {
            return res.status(400).json({ error: "Cannot renew free plan. Please upgrade first." });
        }

        const cycle = billing_cycle || sub.billing_cycle || "monthly";
        const result = await initiateRenewal({
            userId,
            subscriptionId: sub.id,
            provider: provider || payment_method,
            billingCycle: cycle,
            paymentMethod: payment_method,
            metadata: {
                returnUrl: req.body.return_url || req.body.returnUrl,
                cancelUrl: req.body.cancel_url || req.body.cancelUrl
            }
        });

        res.status(201).json({
            message: "Renewal checkout created. Complete payment to extend your subscription.",
            subscription: result.subscription,
            payment: result.payment,
            plan: result.plan,
            requires_payment: true,
            payment_status: result.payment.payment_status,
            subscription_status: result.subscription.status,
            transaction_id: result.payment.transaction_id,
            renewal: true,
            checkout_url: result.checkout_url,
            client_secret: result.client_secret
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== POST /api/billing/upgrade =====
router.post("/api/billing/upgrade", auth, async (req, res) => {    try {
        const { plan_id, billing_cycle = "monthly", payment_method = "stripe" } = req.body;
        if (!plan_id) {
            return res.status(400).json({ error: "plan_id is required" });
        }
        return await createSubscriptionCheckout(req, res, {
            planId: plan_id,
            billingCycle: billing_cycle,
            paymentMethod: payment_method,
            upgrade: true
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== POST /api/billing/downgrade =====
router.post("/api/billing/downgrade", auth, async (req, res) => {
    try {
        const { plan_id } = req.body;
        const userId = req.user.id;

        if (!plan_id) {            return res.status(400).json({ error: "plan_id is required" });
        }

        const planResult = await pool.query("SELECT * FROM subscription_plans WHERE id = $1", [plan_id]);
        if (planResult.rows.length === 0) {
            return res.status(404).json({ error: "Plan not found" });
        }
        const newPlan = planResult.rows[0];

        // Downgrades take effect at end of billing period
        const currentSub = await pool.query(
            "SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' ORDER BY id DESC LIMIT 1",
            [userId]
        );

        // Store pending downgrade in subscription
        const result = await pool.query(
            `UPDATE subscriptions
             SET pending_plan_id = $1, updated_at = CURRENT_TIMESTAMP
             WHERE user_id = $2 AND status = 'active'
             RETURNING *`,
            [plan_id, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "No active subscription found" });
        }

        res.json({
            message: "Downgrade scheduled for end of billing period",
            pendingPlan: newPlan.name,
            effectiveDate: currentSub.rows[0]?.end_date || "End of current period",
            subscription: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== GET /api/billing/admin/stats =====
router.get("/api/billing/admin/stats", requireAdmin, async (req, res) => {
    try {
        // Revenue today
        const revenueToday = await pool.query(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM payments
             WHERE payment_status = 'completed' AND date(created_at) = date('now')`
        );

        // Revenue this month
        const revenueMonth = await pool.query(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM payments
             WHERE payment_status = 'completed'
             AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')`
        );

        // Revenue this year
        const revenueYear = await pool.query(
            `SELECT COALESCE(SUM(amount), 0) AS total
             FROM payments
             WHERE payment_status = 'completed'
             AND strftime('%Y', created_at) = strftime('%Y', 'now')`
        );
        // Active subscribers
        const activeSubscribers = await pool.query(
            `SELECT COUNT(*) AS count FROM subscriptions
             WHERE status = 'active' AND (end_date IS NULL OR end_date > CURRENT_TIMESTAMP)`
        );

        // Expired subscribers
        const expiredSubscribers = await pool.query(
            `SELECT COUNT(*) AS count FROM subscriptions
             WHERE status != 'active' OR (end_date IS NOT NULL AND end_date <= CURRENT_TIMESTAMP)`
        );

        // Payment methods breakdown
        const paymentMethods = await pool.query(
            `SELECT payment_method, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
             FROM payments
             WHERE payment_status = 'completed'
             GROUP BY payment_method
             ORDER BY total DESC`
        );
        // Recent transactions
        const recentTransactions = await pool.query(
            `SELECT * FROM transaction_logs
             ORDER BY created_at DESC
             LIMIT 20`
        );

        res.json({
            summary: {
                revenueToday: Number(revenueToday.rows[0].total || 0),
                revenueThisMonth: Number(revenueMonth.rows[0].total || 0),
                revenueThisYear: Number(revenueYear.rows[0].total || 0),
                activeSubscribers: Number(activeSubscribers.rows[0].count || 0),
                expiredSubscribers: Number(expiredSubscribers.rows[0].count || 0)
            },
            paymentMethodsBreakdown: paymentMethods.rows,
            recentTransactions: recentTransactions.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Ad Limit Check =====

function canCreateAd(userPlan, currentAds) {
    return currentAds < userPlan.ads_limit;
}

function canCreateFeaturedAd(userPlan, currentFeaturedAds) {
    return currentFeaturedAds < userPlan.featured_ads_limit;
}

// ===== Coupon Validation =====

async function validateCoupon(code, userId) {
    if (!code) return { valid: false, error: "No coupon code provided" };
    
    const couponResult = await pool.query(
        "SELECT * FROM coupons WHERE code = $1 AND is_active = true",
        [code.toUpperCase()]
    );
    
    if (couponResult.rows.length === 0) {
        return { valid: false, error: "Invalid coupon code" };
    }
    
    const coupon = couponResult.rows[0];
    
    // Check expiration
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
        return { valid: false, error: "Coupon has expired" };
    }
    
    // Check max uses
    if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
        return { valid: false, error: "Coupon has reached maximum uses" };
    }
    
    // Check if user already used this coupon
    const usedResult = await pool.query(
        "SELECT * FROM coupon_redemptions WHERE coupon_id = $1 AND user_id = $2",
        [coupon.id, userId]
    );
    if (usedResult.rows.length > 0) {
        return { valid: false, error: "You have already used this coupon" };
    }
    
    return { valid: true, coupon };
}

function calculateDiscount(coupon, amount) {
    if (!coupon) return 0;
    if (coupon.discount_type === 'percentage') {
        return Math.round((amount * coupon.discount_value / 100) * 100) / 100;
    }
    // Fixed amount
    return Math.min(coupon.discount_value, amount);
}

// D2 Step 9.9: Shadowed when mounted after subscriptionRoutes in server.js — kept as safe alias for billing-api standalone use.
// Canonical winner in full app: src/modules/subscription/subscription-routes.js POST /api/subscriptions/create

// ===== POST /api/subscriptions/create (safe alias — shadowed in server.js) =====
router.post("/api/subscriptions/create", auth, async (req, res) => {
    try {
        const { plan_id, billing_cycle = "monthly", payment_method = "stripe", coupon_code } = req.body;
        return await createSubscriptionCheckout(req, res, {
            planId: plan_id,
            billingCycle: billing_cycle,
            paymentMethod: payment_method,
            couponCode: coupon_code
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// D2 Step 9.9: Shadowed duplicate routes removed — canonical handlers are in
// src/modules/subscription/subscription-routes.js (registered before billing-api in server.js):
//   POST /api/subscriptions/cancel
//   GET  /api/subscriptions/my-plan
//   POST /api/billing/cancel (monetization-engine registers before billing-api)

// ===== POST /api/subscriptions/upgrade =====
router.post("/api/subscriptions/upgrade", auth, async (req, res) => {
    try {
        const { plan_id, billing_cycle = "monthly", payment_method = "stripe", coupon_code } = req.body;
        return await createSubscriptionCheckout(req, res, {
            planId: plan_id,
            billingCycle: billing_cycle,
            paymentMethod: payment_method,
            couponCode: coupon_code,
            upgrade: true
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== POST /api/payments/stripe =====
router.post("/api/payments/stripe", auth, async (req, res) => {
    try {
        const { plan_id, billing_cycle = "monthly", coupon_code, currency = "USD" } = req.body;
        const userId = req.user.id;        if (plan_id) {
            return await createSubscriptionCheckout(req, res, {
                planId: plan_id,
                billingCycle: billing_cycle,
                paymentMethod: 'stripe',
                couponCode: coupon_code
            });
        }

        return res.status(400).json({
            error: "plan_id is required for subscription payments",
            message: "Use POST /api/subscription/subscribe or provide plan_id for pending checkout"
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== POST /api/payments/paypal =====
router.post("/api/payments/paypal", auth, async (req, res) => {
    try {
        const { plan_id, billing_cycle = "monthly", coupon_code } = req.body;
        const userId = req.user.id;        if (plan_id) {
            return await createSubscriptionCheckout(req, res, {
                planId: plan_id,
                billingCycle: billing_cycle,
                paymentMethod: 'paypal',
                couponCode: coupon_code
            });
        }

        return res.status(400).json({
            error: "plan_id is required for subscription payments",
            message: "Use POST /api/subscription/subscribe or provide plan_id for pending checkout"
        });
    } catch (err) {
        return mapCheckoutError(err, res);
    }
});

// ===== GET /api/billing/payment-methods =====
router.get("/api/billing/payment-methods", (req, res) => {
    res.json({
        supported: Object.keys(PAYMENT_PROVIDERS).filter(key => PAYMENT_PROVIDERS[key].enabled).map(key => ({
            id: key,
            name: PAYMENT_PROVIDERS[key].name,
            enabled: PAYMENT_PROVIDERS[key].enabled
        })),
        billingCycles: Object.keys(BILLING_CYCLES).map(key => ({
            id: key,
            label: BILLING_CYCLES[key].label,
            months: BILLING_CYCLES[key].months
        }))
    });
});

module.exports = router;