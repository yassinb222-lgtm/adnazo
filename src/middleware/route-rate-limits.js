/**
 * Per-route rate limiting (Phase 16.5 Tier 1).
 */
const rateLimit = require('express-rate-limit');

const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many auth attempts, please try again later' }
});

const reportsRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many reports, please try again later' }
});

const uploadRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many uploads, please try again later' }
});

const paymentRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many payment requests, please try again later' }
});

const chatRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many chat requests, please slow down' }
});

const aiRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many AI requests, please slow down' }
});

function applyRouteRateLimits(app) {
    const authPaths = ['/api/login', '/api/register', '/api/auth', '/api/forgot-password', '/api/reset-password'];
    authPaths.forEach((p) => app.use(p, authRateLimit));

    app.use((req, res, next) => {
        const path = req.path || '';
        if (/^\/api\/(payment|billing|wallet|refund|subscriptions|invoices|coupons)/i.test(path)) {
            return paymentRateLimit(req, res, next);
        }
        if (/^\/api\/(chat|communications|conversations|messages)/i.test(path)) {
            return chatRateLimit(req, res, next);
        }
        if (/^\/api\/(ai|assistant|intelligence)/i.test(path)) {
            return aiRateLimit(req, res, next);
        }
        if (req.method === 'POST' && /^\/api\/reports\/?$/i.test(path)) {
            return reportsRateLimit(req, res, next);
        }
        if (req.method === 'POST' && /^\/api\/media\/(upload|upload-direct)/i.test(path)) {
            return uploadRateLimit(req, res, next);
        }
        return next();
    });
}

module.exports = {
    authRateLimit,
    paymentRateLimit,
    chatRateLimit,
    aiRateLimit,
    reportsRateLimit,
    uploadRateLimit,
    applyRouteRateLimits
};
