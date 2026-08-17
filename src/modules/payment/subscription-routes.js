/* Subscription Payment Module — subscribe, cancel, renew */
const { Router } = require("express");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { createNotification } = require("../../utils/notifications");
const { getFreePlan } = require("../../utils/subscription-helpers");
const {
  initiateCheckout,
  initiateRenewal,
  activateFreePlan,
  SubscriptionCheckoutError
} = require("../../payments/subscription-checkout");

const router = Router();

function resolveBillingCycle(body = {}) {
  return (body.billing_cycle || body.billingCycle || "monthly").toString().toLowerCase();
}

function resolveProvider(body = {}) {
  return body.provider || body.payment_method || "stripe";
}

function mapCheckoutError(err, res) {
  if (err instanceof SubscriptionCheckoutError) {
    const code = err.code || "CHECKOUT_ERROR";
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
  return res.status(500).json({ message: "Subscription request failed" });
}

function buildPaidCheckoutResponse(result, message) {
  const payload = {
    subscription: result.subscription,
    plan: result.plan,
    payment: result.payment,
    message,
    requires_payment: true,
    payment_status: result.payment.payment_status,
    subscription_status: result.subscription.status,
    transaction_id: result.payment.transaction_id
  };
  if (result.checkout_url) payload.checkout_url = result.checkout_url;
  if (result.client_secret) payload.client_secret = result.client_secret;
  if (result.provider_payment_id) payload.provider_payment_id = result.provider_payment_id;
  if (result.requires_action) payload.requires_action = true;
  return payload;
}

// POST /api/subscription/subscribe — Subscribe to a plan
router.post("/subscription/subscribe", auth, async (req, res) => {
  try {
    const planId = req.body.plan_id || req.body.planId;
    if (!planId) {
      return res.status(400).json({ message: "plan_id is required" });
    }

    const billingCycle = resolveBillingCycle(req.body);
    const provider = resolveProvider(req.body);
    const paymentMethod = req.body.payment_method || provider;

    const planResult = await pool.query(
      "SELECT * FROM subscription_plans WHERE id = $1 AND (is_active = 1 OR is_active = true)",
      [planId]
    );
    if (planResult.rows.length === 0) {
      return res.status(404).json({ message: "Plan not found" });
    }
    const plan = planResult.rows[0];
    const amount = Number(plan.price);

    if (amount === 0) {
      const result = await activateFreePlan({ userId: req.user.id, planId });
      return res.status(201).json({
        subscription: result.subscription,
        plan: result.plan,
        message: `Subscribed to ${result.plan.name || "Free"} plan successfully`,
        requires_payment: false,
        subscription_status: "active",
        free: true
      });
    }

    const result = await initiateCheckout({
      userId: req.user.id,
      planId,
      provider,
      billingCycle,
      paymentMethod,
      metadata: {
        returnUrl: req.body.return_url || req.body.returnUrl,
        cancelUrl: req.body.cancel_url || req.body.cancelUrl
      }
    });

    return res.status(201).json(
      buildPaidCheckoutResponse(
        result,
        `Checkout created for ${plan.name}. Complete payment to activate your subscription.`
      )
    );
  } catch (err) {
    return mapCheckoutError(err, res);
  }
});

// POST /api/subscription/cancel — Cancel subscription
router.post("/subscription/cancel", auth, async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE subscriptions SET status = 'cancelled', auto_renew = false, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND status = 'active' RETURNING *`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "No active subscription found" });
    }
    const freePlan = await getFreePlan();
    await pool.query(
      `INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date)
       VALUES ($1, $2, 'active', CURRENT_TIMESTAMP, NULL)`,
      [req.user.id, freePlan.id]
    );
    await createNotification(
      req.user.id,
      "subscription",
      "تم إلغاء الاشتراك",
      "تم إلغاء اشتراكك. تم تحويلك إلى الخطة المجانية.",
      {}
    );
    res.json({ message: "Subscription cancelled, downgraded to FREE plan" });
  } catch (err) {
    res.status(500).json({ message: "Subscription cancellation failed" });
  }
});

// POST /api/renew-subscription — Renew subscription
router.post("/renew-subscription", auth, async (req, res) => {
  try {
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
    if (sub.plan_name === "Free" || Number(sub.price) === 0) {
      return res.status(400).json({ message: "Cannot renew free plan. Please upgrade first." });
    }

    const billingCycle = resolveBillingCycle(req.body) || sub.billing_cycle || "monthly";
    const provider = resolveProvider(req.body);
    const paymentMethod = req.body.payment_method || provider;

    const result = await initiateRenewal({
      userId: req.user.id,
      subscriptionId: sub.id,
      provider,
      billingCycle,
      paymentMethod,
      metadata: {
        returnUrl: req.body.return_url || req.body.returnUrl,
        cancelUrl: req.body.cancel_url || req.body.cancelUrl
      }
    });

    return res.status(201).json(
      buildPaidCheckoutResponse(
        result,
        `Renewal checkout created for ${sub.plan_name}. Complete payment to extend your subscription.`
      )
    );
  } catch (err) {
    return mapCheckoutError(err, res);
  }
});

module.exports = router;
