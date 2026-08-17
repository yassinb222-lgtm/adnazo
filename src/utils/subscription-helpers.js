// ============================================================
// Shared Subscription Helpers
// Ad-creation limits: subscription_plans.max_ads is authoritative.
// Missing columns such as max_images must not be queried here.
// Limit checks fail closed on any infrastructure or plan error.
// ============================================================

const pool = require("../../db");

const UNAVAILABLE_MESSAGE = "Advertisement creation is temporarily unavailable";
const UNLIMITED_SENTINELS = new Set([-1, 1000, 999999]);

const userAdGates = new Map();

function withUserAdGate(userId, fn) {
    const key = String(userId);
    const previous = userAdGates.get(key) || Promise.resolve();
    const run = previous.catch(() => undefined).then(fn);
    userAdGates.set(key, run);
    return run;
}

function denyUnavailable() {
    return {
        can_create: false,
        httpStatus: 503,
        current_ads: null,
        max_ads: null,
        plan_name: null,
        message: UNAVAILABLE_MESSAGE
    };
}

function parseMaxAds(raw) {
    if (raw == null || raw === "") return { ok: false };
    const n = Number(raw);
    if (!Number.isFinite(n)) return { ok: false };
    if (UNLIMITED_SENTINELS.has(n)) return { ok: true, maxAds: Infinity };
    if (n < 0) return { ok: false };
    return { ok: true, maxAds: n };
}

async function getUserSubscription(userId) {
    const result = await pool.query(
        `SELECT s.*, sp.name AS plan_name, sp.price, sp.max_ads, sp.featured_ads
         FROM subscriptions s
         JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id = $1 AND s.status = 'active'
         ORDER BY s.id DESC
         LIMIT 1`,
        [userId]
    );
    return result.rows[0] || null;
}

async function getFreePlan() {
    const result = await pool.query(
        "SELECT * FROM subscription_plans WHERE name = 'Free' ORDER BY id ASC LIMIT 1"
    );
    return result.rows[0] || null;
}

async function loadAdLimitPlan(userId) {
    const subscribed = await pool.query(
        `SELECT sp.name AS plan_name, sp.max_ads
         FROM subscriptions s
         JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id = $1 AND s.status = 'active'
         ORDER BY s.id DESC
         LIMIT 1`,
        [userId]
    );
    if (subscribed.rows[0]) return subscribed.rows[0];

    const freePlan = await pool.query(
        `SELECT name AS plan_name, max_ads
         FROM subscription_plans
         WHERE name = 'Free'
         ORDER BY id ASC
         LIMIT 1`
    );
    return freePlan.rows[0] || null;
}

async function checkAdLimit(userId) {
    try {
        if (userId == null) return denyUnavailable();

        const plan = await loadAdLimitPlan(userId);
        if (!plan) return denyUnavailable();

        const parsed = parseMaxAds(plan.max_ads);
        if (!parsed.ok) return denyUnavailable();

        const adsCount = await pool.query(
            `SELECT COUNT(*) AS count
             FROM ads
             WHERE advertiser_id = $1
               AND (is_archived IS NULL OR is_archived = 0)
               AND (status IS NULL OR LOWER(status) != 'archived')`,
            [userId]
        );
        const currentAds = Number(adsCount.rows[0] && adsCount.rows[0].count) || 0;
        const maxAds = parsed.maxAds;
        const canCreate = maxAds === Infinity || currentAds < maxAds;

        return {
            can_create: canCreate,
            httpStatus: canCreate ? 200 : 403,
            current_ads: currentAds,
            max_ads: maxAds,
            plan_name: plan.plan_name,
            message: canCreate
                ? null
                : `Ad limit reached. Your ${plan.plan_name} plan allows maximum ${maxAds} ads. Please upgrade your plan.`
        };
    } catch (err) {
        console.error("[AdLimit] subscription-limit check failed:", err && err.message);
        return denyUnavailable();
    }
}

function sendAdLimitDenial(res, check) {
    const body = { error: check.message || UNAVAILABLE_MESSAGE };
    if (check.httpStatus === 403) {
        body.current_ads = check.current_ads;
        body.max_ads = check.max_ads === Infinity ? -1 : check.max_ads;
        body.plan = check.plan_name;
    }
    res.status(check.httpStatus || 503).json(body);
}

async function rejectIfAdLimitReached(req, res) {
    if (!req.user || req.user.id == null) {
        res.status(401).json({ message: "Unauthorized" });
        return true;
    }
    const check = await checkAdLimit(req.user.id);
    if (check.can_create) return false;
    sendAdLimitDenial(res, check);
    return true;
}

async function withAdCreationLimit(req, res, createFn) {
    if (!req.user || req.user.id == null) {
        res.status(401).json({ message: "Unauthorized" });
        return;
    }
    return withUserAdGate(req.user.id, async () => {
        if (await rejectIfAdLimitReached(req, res)) return;
        return createFn();
    });
}

async function rejectIfUserAdLimitReached(res, userId) {
    const check = await checkAdLimit(userId);
    if (check.can_create) return false;
    sendAdLimitDenial(res, check);
    return true;
}

module.exports = {
    getUserSubscription,
    getFreePlan,
    checkAdLimit,
    rejectIfAdLimitReached,
    rejectIfUserAdLimitReached,
    withAdCreationLimit,
    sendAdLimitDenial,
    UNAVAILABLE_MESSAGE
};
