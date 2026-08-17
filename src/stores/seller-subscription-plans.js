/**
 * Seller Subscription Plans (Phase 15.1)
 * Integrates with Phase 14.2 payment/subscription infrastructure.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./seller-marketplace-schema');

ensureSchema();

const SELLER_PLANS = {
    Free: {
        tier: 'Free', price: 0, adLimit: 5, storeEnabled: false,
        analyticsLimit: 100, priorityRanking: 0, featuredSlots: 0
    },
    Starter: {
        tier: 'Starter', price: 9.99, adLimit: 25, storeEnabled: true,
        analyticsLimit: 500, priorityRanking: 1, featuredSlots: 1
    },
    Professional: {
        tier: 'Professional', price: 29.99, adLimit: 100, storeEnabled: true,
        analyticsLimit: 2000, priorityRanking: 2, featuredSlots: 3
    },
    Business: {
        tier: 'Business', price: 79.99, adLimit: 500, storeEnabled: true,
        analyticsLimit: 10000, priorityRanking: 3, featuredSlots: 10
    },
    Enterprise: {
        tier: 'Enterprise', price: 199.99, adLimit: -1, storeEnabled: true,
        analyticsLimit: -1, priorityRanking: 5, featuredSlots: -1
    }
};

function getPlan(tier) {
    return SELLER_PLANS[tier] || SELLER_PLANS.Free;
}

function getAllPlans() {
    return Object.values(SELLER_PLANS);
}

function getUserSellerSubscription(userId) {
    const row = db.prepare(`
        SELECT * FROM seller_subscriptions
        WHERE user_id = ? AND status = 'active' AND deleted_at IS NULL
        ORDER BY id DESC LIMIT 1
    `).get(userId);
    if (row) return { ...row, plan: getPlan(row.plan_tier) };
    return { user_id: userId, plan_tier: 'Free', status: 'active', plan: SELLER_PLANS.Free };
}

function subscribeUser(userId, tier) {
    const plan = getPlan(tier);
    if (!plan) throw new Error(`Invalid plan tier: ${tier}`);

    db.prepare(`
        UPDATE seller_subscriptions SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND status = 'active'
    `).run(userId);

    const result = db.prepare(`
        INSERT INTO seller_subscriptions
            (user_id, plan_tier, status, ad_limit, store_enabled, analytics_limit, priority_ranking)
        VALUES (?, ?, 'active', ?, ?, ?, ?)
    `).run(userId, tier, plan.adLimit, plan.storeEnabled ? 1 : 0, plan.analyticsLimit, plan.priorityRanking);

    return db.prepare('SELECT * FROM seller_subscriptions WHERE id = ?').get(result.lastInsertRowid);
}

function canCreateStore(userId) {
    const sub = getUserSellerSubscription(userId);
    return sub.plan.storeEnabled || sub.store_enabled === 1;
}

function getAdLimit(userId) {
    return getUserSellerSubscription(userId).plan.adLimit;
}

function getFeaturedSlots(userId) {
    return getUserSellerSubscription(userId).plan.featuredSlots;
}

module.exports = {
    SELLER_PLANS,
    getPlan,
    getAllPlans,
    getUserSellerSubscription,
    subscribeUser,
    canCreateStore,
    getAdLimit,
    getFeaturedSlots
};
