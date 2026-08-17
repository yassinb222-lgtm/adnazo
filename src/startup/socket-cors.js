/**
 * Socket.IO CORS configuration (Phase 16.5 Tier 1).
 * Uses ALLOWED_ORIGINS — never wildcard on hardened public runtimes.
 */
const { isHardenedPublicRuntime } = require('./runtime-mode');
const { parseAllowedOrigins } = require('./http-security-runtime');

function getSocketCorsOptions(env = process.env) {
    const origins = parseAllowedOrigins(env);
    const hardened = isHardenedPublicRuntime(env);

    if (hardened) {
        return {
            origin: origins,
            methods: ['GET', 'POST'],
            credentials: true
        };
    }

    return {
        origin: (origin, callback) => {
            callback(null, true);
        },
        methods: ['GET', 'POST'],
        credentials: true
    };
}

module.exports = { getSocketCorsOptions, parseAllowedOrigins };
