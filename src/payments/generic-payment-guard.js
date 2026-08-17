/**
 * Generic / wallet HTTP payment routes accept client-controlled amounts.
 * They are disabled on hardened public production. Canonical subscription
 * checkout remains the only public payment path.
 */
const { isHardenedPublicRuntime } = require('../startup/runtime-mode');

const DISABLED_CODE = 'ROUTE_DISABLED_IN_PRODUCTION';
const DISABLED_MESSAGE = 'Generic payment and wallet deposit routes are disabled in production. Use the server-authoritative subscription checkout.';

function genericPaymentRoutesDisabled(env = process.env) {
    return isHardenedPublicRuntime(env);
}

function rejectGenericPaymentRoute(res, env = process.env) {
    if (!genericPaymentRoutesDisabled(env)) return false;
    res.status(403).json({
        error: DISABLED_CODE,
        code: DISABLED_CODE,
        message: DISABLED_MESSAGE
    });
    return true;
}

module.exports = {
    DISABLED_CODE,
    DISABLED_MESSAGE,
    genericPaymentRoutesDisabled,
    rejectGenericPaymentRoute
};
