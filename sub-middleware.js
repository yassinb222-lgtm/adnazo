const db = require('./db');

// Helper: Get user's current active subscription with plan details
async function getUserSubscription(userId) {
    const result = await db.query(
        `SELECT s.*, sp.name as plan_name, sp.price, sp.max_ads, sp.max_products, 
                sp.max_brands, sp.max_images, sp.featured_ads_limit, sp.analytics_access, 
                sp.verification_access, sp.priority_support, sp.duration_days, sp.description
         FROM subscriptions s
         JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id = $1 AND s.status = 'active'
         ORDER BY s.id DESC LIMIT 1`,
        [userId]
    );
    return result.rows[0] || null;
}

// Helper: Get the Free plan
async function getFreePlan() {
    const result = await db.query("SELECT * FROM subscription_plans WHERE name = 'Free'");
    return result.rows[0] || null;
}

// Helper: Get user's plan (subscription or free)
async function getUserPlan(userId) {
    const subscription = await getUserSubscription(userId);
    if (subscription) return subscription;
    return await getFreePlan();
}

// Helper: Count user's ads
async function countUserAds(userId) {
    const result = await db.query("SELECT COUNT(*) as count FROM ads WHERE user_id = $1", [userId]);
    return result.rows[0].count;
}

// Helper: Count user's products
async function countUserProducts(userId) {
    const result = await db.query("SELECT COUNT(*) as count FROM products WHERE user_id = $1", [userId]);
    return result.rows[0].count;
}

// Helper: Count user's brands
async function countUserBrands(userId) {
    const result = await db.query("SELECT COUNT(*) as count FROM brands WHERE user_id = $1", [userId]);
    return result.rows[0].count;
}

// Helper: Check if user can create an ad
async function checkAdLimit(userId) {
    const plan = await getUserPlan(userId);
    const adCount = await countUserAds(userId);
    const limit = plan.max_ads || 0;
    return {
        allowed: adCount < limit,
        current: adCount,
        limit: limit,
        remaining: Math.max(0, limit - adCount),
        plan: plan
    };
}

// Helper: Check if user can create a product
async function checkProductLimit(userId) {
    const plan = await getUserPlan(userId);
    const productCount = await countUserProducts(userId);
    const limit = plan.max_products || 0;
    return {
        allowed: productCount < limit,
        current: productCount,
        limit: limit,
        remaining: Math.max(0, limit - productCount),
        plan: plan
    };
}

// Helper: Check if user can create a brand
async function checkBrandLimit(userId) {
    const plan = await getUserPlan(userId);
    const brandCount = await countUserBrands(userId);
    const limit = plan.max_brands || 0;
    return {
        allowed: brandCount < limit,
        current: brandCount,
        limit: limit,
        remaining: Math.max(0, limit - brandCount),
        plan: plan
    };
}

// Helper: Check if user has analytics access
async function hasAnalyticsAccess(userId) {
    const plan = await getUserPlan(userId);
    return plan.analytics_access === 1 || plan.analytics_access === true;
}

// Helper: Check if user has verification access
async function hasVerificationAccess(userId) {
    const plan = await getUserPlan(userId);
    return plan.verification_access === 1 || plan.verification_access === true;
}

// Middleware: Validate plan limit for ad creation
async function validateAdLimit(req, res, next) {
    try {
        const check = await checkAdLimit(req.user.id);
        if (!check.allowed) {
            return res.status(403).json({
                message: "لقد وصلت إلى الحد الأقصى من الإعلانات في خطتك الحالية",
                current: check.current,
                limit: check.limit,
                plan: check.plan.plan_name || check.plan.name,
                upgradeUrl: "/pricing.html"
            });
        }
        req.subscriptionCheck = check;
        next();
    } catch (err) {
        console.error('Ad limit validation error:', err);
        res.status(500).json({ message: "خطأ في التحقق من حدود الاشتراك" });
    }
}

// Middleware: Validate plan limit for product creation
async function validateProductLimit(req, res, next) {
    try {
        const check = await checkProductLimit(req.user.id);
        if (!check.allowed) {
            return res.status(403).json({
                message: "لقد وصلت إلى الحد الأقصى من المنتجات في خطتك الحالية",
                current: check.current,
                limit: check.limit,
                plan: check.plan.plan_name || check.plan.name,
                upgradeUrl: "/pricing.html"
            });
        }
        req.subscriptionCheck = check;
        next();
    } catch (err) {
        console.error('Product limit validation error:', err);
        res.status(500).json({ message: "خطأ في التحقق من حدود الاشتراك" });
    }
}

// Middleware: Validate plan limit for brand creation
async function validateBrandLimit(req, res, next) {
    try {
        const check = await checkBrandLimit(req.user.id);
        if (!check.allowed) {
            return res.status(403).json({
                message: "لقد وصلت إلى الحد الأقصى من العلامات التجارية في خطتك الحالية",
                current: check.current,
                limit: check.limit,
                plan: check.plan.plan_name || check.plan.name,
                upgradeUrl: "/pricing.html"
            });
        }
        req.subscriptionCheck = check;
        next();
    } catch (err) {
        console.error('Brand limit validation error:', err);
        res.status(500).json({ message: "خطأ في التحقق من حدود الاشتراك" });
    }
}

// Middleware: Check analytics access
async function requireAnalyticsAccess(req, res, next) {
    try {
        const hasAccess = await hasAnalyticsAccess(req.user.id);
        if (!hasAccess) {
            return res.status(403).json({
                message: "هذه الميزة متاحة فقط في الخطط المدفوعة",
                upgradeUrl: "/pricing.html"
            });
        }
        next();
    } catch (err) {
        console.error('Analytics access check error:', err);
        res.status(500).json({ message: "خطأ في التحقق من الصلاحيات" });
    }
}

// Middleware: Check verification access
async function requireVerificationAccess(req, res, next) {
    try {
        const hasAccess = await hasVerificationAccess(req.user.id);
        if (!hasAccess) {
            return res.status(403).json({
                message: "التحقق متاح فقط في خطط Pro و Enterprise",
                upgradeUrl: "/pricing.html"
            });
        }
        next();
    } catch (err) {
        console.error('Verification access check error:', err);
        res.status(500).json({ message: "خطأ في التحقق من الصلاحيات" });
    }
}

// Get subscription usage stats
async function getSubscriptionUsage(userId) {
    const plan = await getUserPlan(userId);
    const adCount = await countUserAds(userId);
    const productCount = await countUserProducts(userId);
    const brandCount = await countUserBrands(userId);
    
    return {
        plan: plan,
        usage: {
            ads: {
                current: adCount,
                limit: plan.max_ads || 0,
                remaining: Math.max(0, (plan.max_ads || 0) - adCount)
            },
            products: {
                current: productCount,
                limit: plan.max_products || 0,
                remaining: Math.max(0, (plan.max_products || 0) - productCount)
            },
            brands: {
                current: brandCount,
                limit: plan.max_brands || 0,
                remaining: Math.max(0, (plan.max_brands || 0) - brandCount)
            }
        },
        features: {
            analytics_access: plan.analytics_access === 1 || plan.analytics_access === true,
            verification_access: plan.verification_access === 1 || plan.verification_access === true,
            priority_support: plan.priority_support === 1 || plan.priority_support === true,
            featured_ads: plan.featured_ads || 0
        }
    };
}

module.exports = {
    getUserSubscription,
    getFreePlan,
    getUserPlan,
    countUserAds,
    countUserProducts,
    countUserBrands,
    checkAdLimit,
    checkProductLimit,
    checkBrandLimit,
    hasAnalyticsAccess,
    hasVerificationAccess,
    validateAdLimit,
    validateProductLimit,
    validateBrandLimit,
    requireAnalyticsAccess,
    requireVerificationAccess,
    getSubscriptionUsage
};