/**
 * CORS and global rate-limit decisions for public vs local runtimes.
 * Production/hardened deployments never use development-open CORS.
 */
const { isHardenedPublicRuntime } = require('./runtime-mode');

function parseAllowedOrigins(env = process.env) {
    const raw = env.ALLOWED_ORIGINS || 'http://localhost:3000';
    return String(raw).split(',').map((origin) => origin.trim()).filter(Boolean);
}

function createCorsOriginDelegate(env = process.env) {
    const allowedOrigins = parseAllowedOrigins(env);
    const hardened = isHardenedPublicRuntime(env);

    return (origin, callback) => {
        if (!origin) {
            callback(null, true);
            return;
        }
        if (allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
        }
        if (!hardened) {
            callback(null, true);
            return;
        }
        callback(new Error('Not allowed by CORS'));
    };
}

function shouldApplyGlobalRateLimit(env = process.env) {
    return isHardenedPublicRuntime(env);
}

module.exports = {
    parseAllowedOrigins,
    createCorsOriginDelegate,
    shouldApplyGlobalRateLimit
};
