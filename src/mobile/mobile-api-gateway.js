/**
 * Mobile API Gateway (Phase 14.4)
 *
 * Mobile request routing, version handling, device metadata extraction,
 * and standardized mobile response envelopes.
 */
const { Router } = require('express');
const jwt = require('jsonwebtoken');
const mobileSessionManager = require('./mobile-session-manager');
const { assertJwtSessionValid } = require('../modules/auth/session-revocation');

const API_VERSION = 'v1';
const MOBILE_API_VERSION = '1.0.0';
const SUPPORTED_VERSIONS = ['v1'];

const DEVICE_HEADERS = {
    DEVICE_ID: 'x-device-id',
    PLATFORM: 'x-device-platform',
    APP_VERSION: 'x-app-version',
    OS_VERSION: 'x-os-version',
    DEVICE_MODEL: 'x-device-model',
    API_VERSION: 'x-api-version'
};

function ensureSchema() {
    // Schema ensured by device-manager and session-manager modules
}

function extractDeviceMetadata(req) {
    const h = req.headers;
    return {
        deviceId: h[DEVICE_HEADERS.DEVICE_ID] || req.body?.device_id || null,
        platform: h[DEVICE_HEADERS.PLATFORM] || req.body?.platform || null,
        appVersion: h[DEVICE_HEADERS.APP_VERSION] || req.body?.app_version || null,
        osVersion: h[DEVICE_HEADERS.OS_VERSION] || req.body?.os_version || null,
        deviceModel: h[DEVICE_HEADERS.DEVICE_MODEL] || req.body?.device_model || null,
        apiVersion: h[DEVICE_HEADERS.API_VERSION] || API_VERSION,
        userAgent: h['user-agent'] || null,
        ipAddress: req.ip || req.connection?.remoteAddress || null
    };
}

function wrapResponse(data, meta = {}) {
    return {
        success: true,
        data,
        meta: {
            apiVersion: API_VERSION,
            mobileApiVersion: MOBILE_API_VERSION,
            timestamp: new Date().toISOString(),
            ...meta
        },
        error: null
    };
}

function wrapError(code, message, statusCode = 400) {
    return {
        success: false,
        data: null,
        meta: { apiVersion: API_VERSION, timestamp: new Date().toISOString() },
        error: { code, message, statusCode }
    };
}

function versionMiddleware(req, res, next) {
    const requestedVersion = req.headers[DEVICE_HEADERS.API_VERSION] ||
        req.query.api_version ||
        API_VERSION;

    if (!SUPPORTED_VERSIONS.includes(requestedVersion)) {
        return res.status(400).json(wrapError(
            'UNSUPPORTED_VERSION',
            `API version '${requestedVersion}' is not supported. Supported: ${SUPPORTED_VERSIONS.join(', ')}`,
            400
        ));
    }

    req.apiVersion = requestedVersion;
    req.deviceMeta = extractDeviceMetadata(req);

    res.setHeader('X-API-Version', API_VERSION);
    res.setHeader('X-Mobile-API', `adsmarket-mobile-${API_VERSION}`);
    res.setHeader('X-Mobile-API-Version', MOBILE_API_VERSION);

    next();
}

function deviceMetadataMiddleware(req, res, next) {
    req.deviceMeta = extractDeviceMetadata(req);
    next();
}

async function mobileAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : authHeader;

    if (!token) {
        return res.status(401).json(wrapError('UNAUTHORIZED', 'Authentication required', 401));
    }

    // Try JWT first (web/mobile shared tokens)
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        try {
            assertJwtSessionValid(decoded);
        } catch (sessionErr) {
            if (sessionErr.statusCode === 503) {
                return res.status(503).json(wrapError('UNAVAILABLE', 'Authentication unavailable', 503));
            }
            return res.status(401).json(wrapError('INVALID_TOKEN', 'Invalid or expired token', 401));
        }
        req.user = { ...decoded, role: decoded.role || 'user' };
        req.authMethod = 'jwt';
        return next();
    } catch (_) {}

    // Fall back to mobile session token
    try {
        const session = await mobileSessionManager.validateAccessToken(token);
        if (session) {
            req.user = { id: session.userId, role: session.role || 'user' };
            req.session = session;
            req.authMethod = 'mobile_session';
            return next();
        }
    } catch (_) {}

    return res.status(401).json(wrapError('INVALID_TOKEN', 'Invalid or expired token', 401));
}

function createMobileRouter() {
    const router = Router();
    router.use(versionMiddleware);
    router.use(deviceMetadataMiddleware);
    return router;
}

function createV1GatewayRouter(mobileRouter) {
    const v1Router = Router();

    v1Router.get('/health', (req, res) => {
        res.json(wrapResponse({
            status: 'ok',
            version: API_VERSION,
            mobileApiVersion: MOBILE_API_VERSION,
            supportedVersions: SUPPORTED_VERSIONS
        }));
    });

    if (mobileRouter) {
        v1Router.use('/mobile', mobileRouter);
    }

    return v1Router;
}

function routeNotFound(req, res) {
    res.status(404).json(wrapError('NOT_FOUND', `Route ${req.method} ${req.path} not found`, 404));
}

module.exports = {
    API_VERSION,
    MOBILE_API_VERSION,
    SUPPORTED_VERSIONS,
    DEVICE_HEADERS,
    ensureSchema,
    extractDeviceMetadata,
    wrapResponse,
    wrapError,
    versionMiddleware,
    deviceMetadataMiddleware,
    mobileAuth,
    createMobileRouter,
    createV1GatewayRouter,
    routeNotFound
};
