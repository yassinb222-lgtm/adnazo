const { db } = require("./db");

/**
 * D2 Step 9.6 — Paid subscription entitlement authority.
 * CANONICAL: subscriptions (D1 provider-confirmed lifecycle)
 * LEGACY (non-authoritative): user_subscriptions — not read or written for entitlement.
 */
const CANONICAL_SUBSCRIPTION_TABLE = 'subscriptions';

// ===== Plans =====

function getPlans() {
    return db.prepare(`
        SELECT * FROM subscription_plans
        ORDER BY price ASC
    `).all();
}

function getPlan(planId) {
    return db.prepare(`
        SELECT * FROM subscription_plans WHERE id = ?
    `).get(planId);
}

// ===== Subscriptions =====

function createSubscription(userId, planId, paymentMethod, couponCode) {
    throw new Error(
        'Direct subscription creation is disabled. Use POST /api/subscription/subscribe or initiateCheckout() after provider confirmation.'
    );
}

function renewSubscription(userId) {
    throw new Error(
        'Direct subscription renewal is disabled. Use POST /api/renew-subscription or initiateRenewal(); extension requires confirmFromProvider().'
    );
}

function cancelSubscription(userId) {
    db.prepare(`
        UPDATE subscriptions
        SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND status = 'active'
    `).run(userId);

    const freePlan = db.prepare(`
        SELECT * FROM subscription_plans WHERE name = 'Free'
    `).get();

    if (freePlan) {
        const existingFree = db.prepare(`
            SELECT id FROM subscriptions
            WHERE user_id = ? AND plan_id = ? AND status = 'active'
        `).get(userId, freePlan.id);

        if (!existingFree) {
            db.prepare(`
                INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date)
                VALUES (?, ?, 'active', CURRENT_TIMESTAMP, NULL)
            `).run(userId, freePlan.id);
        }
    }

    return getUserPlan(userId);
}

function getUserPlan(userId) {
    return db.prepare(`
        SELECT
            sp.*
        FROM subscriptions s
        JOIN subscription_plans sp
        ON s.plan_id = sp.id
        WHERE s.user_id = ?
        AND s.status = 'active'
        AND (s.end_date IS NULL OR s.end_date > datetime('now'))
        ORDER BY s.id DESC
        LIMIT 1
    `).get(userId);
}

function getMyPlan(userId) {
    return getUserPlan(userId);
}

function hasPaidSubscription(userId) {
    const plan = getUserPlan(userId);
    if (!plan) return false;
    return Number(plan.price) > 0 && plan.name !== 'Free';
}

function getCanonicalActiveSubscription(userId) {
    return db.prepare(`
        SELECT s.*, sp.name AS plan_name, sp.price
        FROM subscriptions s
        JOIN subscription_plans sp ON sp.id = s.plan_id
        WHERE s.user_id = ?
          AND s.status = 'active'
          AND (s.end_date IS NULL OR s.end_date > datetime('now'))
        ORDER BY s.id DESC
        LIMIT 1
    `).get(userId);
}

// ===== Featured Ads =====

function featureAd(userId, adId) {
    const plan = getUserPlan(userId);
    if (!plan || plan.featured_ads <= 0) throw new Error("Featured ads not available on your plan");

    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);

    return db.prepare(`
        INSERT INTO featured_ads
        (
            ad_id,
            user_id,
            start_date,
            end_date,
            is_active
        )
        VALUES
        (
            ?,
            ?,
            CURRENT_TIMESTAMP,
            ?,
            1
        )
    `).run(adId, userId, endDate.toISOString());
}

function getFeaturedAds() {
    return db.prepare(`
        SELECT fa.*, a.title, a.image_url, a.price
        FROM featured_ads fa
        JOIN ads a ON a.id = fa.ad_id
        WHERE fa.is_active = 1 AND fa.end_date > CURRENT_TIMESTAMP
        ORDER BY fa.created_at DESC
    `).all();
}

// ===== Pinned Ads =====

function pinAd(userId, adId, category) {
    const plan = getUserPlan(userId);
    if (!plan || plan.pinned_ads <= 0) throw new Error("Pinned ads not available on your plan");

    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);

    return db.prepare(`
        INSERT INTO pinned_ads
        (
            ad_id,
            user_id,
            category,
            start_date,
            end_date,
            is_active
        )
        VALUES
        (
            ?,
            ?,
            ?,
            CURRENT_TIMESTAMP,
            ?,
            1
        )
    `).run(adId, userId, category || null, endDate.toISOString());
}

function getPinnedAds(category) {
    if (category) {
        return db.prepare(`
            SELECT pa.*, a.title, a.image_url, a.price
            FROM pinned_ads pa
            JOIN ads a ON a.id = pa.ad_id
            WHERE pa.is_active = 1 AND pa.end_date > CURRENT_TIMESTAMP
            AND pa.category = ?
            ORDER BY pa.created_at DESC
        `).all(category);
    }
    return db.prepare(`
        SELECT pa.*, a.title, a.image_url, a.price
        FROM pinned_ads pa
        JOIN ads a ON a.id = pa.ad_id
        WHERE pa.is_active = 1 AND pa.end_date > CURRENT_TIMESTAMP
        ORDER BY pa.created_at DESC
    `).all();
}

// ===== Coupons =====

function createCoupon(code, discountType, discountValue, expiresAt) {
    return db.prepare(`
        INSERT INTO coupons
        (
            code,
            discount_type,
            discount_value,
            expires_at,
            active
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            1
        )
    `).run(code, discountType, discountValue, expiresAt || null);
}

function getCoupons() {
    return db.prepare(`
        SELECT * FROM coupons ORDER BY id DESC
    `).all();
}

// ===== Payments & Invoices =====

function createInvoice(userId, paymentId, invoiceNumber, amount) {
    return db.prepare(`
        INSERT INTO invoices
        (
            user_id,
            payment_id,
            invoice_number,
            amount
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?
        )
    `).run(
        userId,
        paymentId,
        invoiceNumber,
        amount
    );
}

function getPaymentHistory(userId) {
    return db.prepare(`
        SELECT p.*, sp.name AS plan_name
        FROM payments p
        LEFT JOIN subscriptions s ON s.id = p.subscription_id
        LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
    `).all(userId);
}

function getInvoices(userId) {
    return db.prepare(`
        SELECT * FROM invoices
        WHERE user_id = ?
        ORDER BY created_at DESC
    `).all(userId);
}

// ===== Admin Revenue =====

function getAdminRevenue() {
    const monthly = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) AS total
        FROM payments
        WHERE payment_status = 'completed'
        AND created_at >= datetime('now', '-30 days')
    `).get();

    const yearly = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) AS total
        FROM payments
        WHERE payment_status = 'completed'
        AND created_at >= datetime('now', '-365 days')
    `).get();

    const activeSubs = db.prepare(`
        SELECT COUNT(*) AS count FROM subscriptions
        WHERE status = 'active'
          AND (end_date IS NULL OR end_date > datetime('now'))
    `).get();

    const expiredSubs = db.prepare(`
        SELECT COUNT(*) AS count FROM subscriptions
        WHERE status IN ('expired', 'cancelled')
           OR (status = 'active' AND end_date IS NOT NULL AND end_date <= datetime('now'))
    `).get();

    return {
        monthly_revenue: monthly.total,
        yearly_revenue: yearly.total,
        active_subscriptions: activeSubs.count,
        expired_subscriptions: expiredSubs.count
    };
}

module.exports = {
    CANONICAL_SUBSCRIPTION_TABLE,
    getPlans,
    getPlan,
    createSubscription,
    renewSubscription,
    cancelSubscription,
    getUserPlan,
    getMyPlan,
    hasPaidSubscription,
    getCanonicalActiveSubscription,
    featureAd,
    getFeaturedAds,
    pinAd,
    getPinnedAds,
    createCoupon,
    getCoupons,
    getPaymentHistory,
    getInvoices,
    createInvoice,
    getAdminRevenue
};
