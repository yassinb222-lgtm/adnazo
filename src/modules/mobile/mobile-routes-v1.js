/**
 * Mobile Routes v1 (Phase 14.4)
 *
 * Versioned mobile API endpoints at /api/mobile/v1/*
 * Also available at /api/v1/mobile/* via v1AliasRouter.
 */
const { Router } = require('express');
const pool = require('../../../db');
const mobileGateway = require('../../mobile/mobile-api-gateway');
const deviceManager = require('../../mobile/device-manager');
const mobileSessionManager = require('../../mobile/mobile-session-manager');
const pushNotificationService = require('../../mobile/push-notification-service');
const mobileOptimizer = require('../../mobile/mobile-optimizer');
const recommendationService = require('../../ai/recommendation-service');

const router = Router();
const v1AliasRouter = Router();

function useMiddleware(r) {
    r.use(mobileGateway.versionMiddleware);
    r.use(mobileGateway.deviceMetadataMiddleware);
}

useMiddleware(router);
useMiddleware(v1AliasRouter);

async function handleDeviceRegister(req, res) {
    try {
        const meta = req.deviceMeta;
        const device = deviceManager.registerDevice(req.user.id, {
            deviceId: req.body.device_id || meta.deviceId,
            platform: req.body.platform || meta.platform,
            appVersion: req.body.app_version || meta.appVersion,
            osVersion: req.body.os_version || meta.osVersion,
            deviceModel: req.body.device_model || meta.deviceModel,
            pushToken: req.body.push_token,
            pushProvider: req.body.push_provider
        });

        const session = mobileSessionManager.createSession(req.user.id, device.deviceId, {
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent
        });

        mobileOptimizer.applyCacheHeaders(res, 'NO_CACHE');

        res.status(201).json(mobileGateway.wrapResponse({
            device,
            session: {
                accessToken: session.accessToken,
                refreshToken: session.refreshToken,
                expiresAt: session.expiresAt,
                tokenType: session.tokenType
            },
            activeDevices: deviceManager.countActiveDevices(req.user.id)
        }));
    } catch (err) {
        res.status(400).json(mobileGateway.wrapError('REGISTER_FAILED', err.message, 400));
    }
}

async function handleDeviceUpdate(req, res) {
    try {
        const deviceId = req.body.device_id || req.deviceMeta.deviceId;
        if (!deviceId) {
            return res.status(400).json(mobileGateway.wrapError('VALIDATION', 'device_id is required', 400));
        }
        const device = deviceManager.getDevice(deviceId);
        if (!device || device.userId !== req.user.id) {
            return res.status(404).json(mobileGateway.wrapError('NOT_FOUND', 'Device not found', 404));
        }
        const updated = deviceManager.updateDevice(deviceId, req.body);
        deviceManager.touchDevice(deviceId);
        res.json(mobileGateway.wrapResponse({ device: updated }));
    } catch (err) {
        res.status(400).json(mobileGateway.wrapError('UPDATE_FAILED', err.message, 400));
    }
}

async function handleDeviceRevoke(req, res) {
    try {
        const deviceId = req.body.device_id || req.deviceMeta.deviceId;
        if (!deviceId) {
            return res.status(400).json(mobileGateway.wrapError('VALIDATION', 'device_id is required', 400));
        }
        const revoked = deviceManager.revokeDevice(deviceId, req.user.id);
        if (!revoked) {
            return res.status(404).json(mobileGateway.wrapError('NOT_FOUND', 'Device not found', 404));
        }
        mobileSessionManager.revokeDeviceSessions(deviceId);
        res.json(mobileGateway.wrapResponse({ device: revoked, message: 'Device revoked successfully' }));
    } catch (err) {
        res.status(400).json(mobileGateway.wrapError('REVOKE_FAILED', err.message, 400));
    }
}

async function handleAuthRefresh(req, res) {
    try {
        const { refresh_token } = req.body;
        if (!refresh_token) {
            return res.status(400).json(mobileGateway.wrapError('VALIDATION', 'refresh_token is required', 400));
        }
        const session = mobileSessionManager.refreshSession(refresh_token);
        if (!session) {
            return res.status(401).json(mobileGateway.wrapError('INVALID_REFRESH', 'Invalid or expired refresh token', 401));
        }
        res.json(mobileGateway.wrapResponse({ session }));
    } catch (err) {
        res.status(500).json(mobileGateway.wrapError('REFRESH_FAILED', err.message, 500));
    }
}

async function handleProfile(req, res) {
    try {
        const result = await pool.query(
            'SELECT id, full_name, email, role, language, created_at FROM users WHERE id = $1',
            [req.user.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json(mobileGateway.wrapError('NOT_FOUND', 'User not found', 404));
        }
        const devices = deviceManager.getUserDevices(req.user.id);
        const sessions = mobileSessionManager.getActiveSessions(req.user.id);
        mobileOptimizer.applyCacheHeaders(res, 'PROFILE');
        res.json(mobileGateway.wrapResponse({
            user: mobileOptimizer.optimizeUser(result.rows[0]),
            devices: devices.length,
            activeSessions: sessions.length
        }));
    } catch (err) {
        res.status(500).json(mobileGateway.wrapError('PROFILE_FAILED', err.message, 500));
    }
}

async function handleDashboard(req, res) {
    try {
        const userId = req.user.id;
        let stats = {};
        if (req.user.role === 'advertiser') {
            const adsResult = await pool.query(
                `SELECT COUNT(*) AS total,
                        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
                 FROM ads WHERE advertiser_id = $1`,
                [userId]
            );
            stats = { ads: adsResult.rows[0] };
        } else {
            try {
                const favResult = await pool.query(
                    'SELECT COUNT(*) AS total FROM favorites WHERE user_id = $1', [userId]
                );
                stats = { favorites: favResult.rows[0].total };
            } catch (_) {
                stats = { favorites: 0 };
            }
        }

        const recentAds = await pool.query(
            `SELECT id, title, description, category, country, brand, platform,
                    image_url, status, views, favorites, created_at, is_featured
             FROM ads WHERE status = 'active'
               AND (is_archived IS NULL OR is_archived = false)
             ORDER BY created_at DESC LIMIT 10`
        );

        const notifications = pushNotificationService.getUserNotifications(userId, 5);
        mobileOptimizer.applyCacheHeaders(res, 'FEED');

        res.json(mobileGateway.wrapResponse(
            mobileOptimizer.optimizeDashboard({ stats, recentAds: recentAds.rows, notifications })
        ));
    } catch (err) {
        res.status(500).json(mobileGateway.wrapError('DASHBOARD_FAILED', err.message, 500));
    }
}

async function handleRecommendations(req, res) {
    try {
        const { limit, type = 'personalized' } = req.query;
        const limitVal = parseInt(limit, 10) || 8;
        let ads;
        switch (type) {
            case 'trending': ads = await recommendationService.getTrendingAds(limitVal); break;
            case 'popular': ads = await recommendationService.getPopularAds(limitVal); break;
            case 'new': ads = await recommendationService.getNewAds(limitVal); break;
            default: ads = await recommendationService.getPersonalizedAds(req.user.id, limitVal);
        }
        mobileOptimizer.applyCacheHeaders(res, 'RECOMMENDATIONS');
        res.json(mobileGateway.wrapResponse(mobileOptimizer.optimizeRecommendations(ads, { type })));
    } catch (err) {
        res.status(500).json(mobileGateway.wrapError('RECOMMENDATIONS_FAILED', err.message, 500));
    }
}

function handleDevicesList(req, res) {
    const devices = deviceManager.getUserDevices(req.user.id);
    res.json(mobileGateway.wrapResponse({ devices, count: devices.length }));
}

function handlePushStatus(req, res) {
    res.json(mobileGateway.wrapResponse({
        readiness: pushNotificationService.isReady(),
        pendingCount: pushNotificationService.getPendingCount(),
        supportedTypes: Object.values(pushNotificationService.NOTIFICATION_TYPES)
    }));
}

function mountRoutes(r, prefix) {
    r.post(`${prefix}/device/register`, mobileGateway.mobileAuth, handleDeviceRegister);
    r.post(`${prefix}/device/update`, mobileGateway.mobileAuth, handleDeviceUpdate);
    r.post(`${prefix}/device/revoke`, mobileGateway.mobileAuth, handleDeviceRevoke);
    r.post(`${prefix}/auth/refresh`, handleAuthRefresh);
    r.get(`${prefix}/profile`, mobileGateway.mobileAuth, handleProfile);
    r.get(`${prefix}/dashboard`, mobileGateway.mobileAuth, handleDashboard);
    r.get(`${prefix}/recommendations`, mobileGateway.mobileAuth, handleRecommendations);
    r.get(`${prefix}/devices`, mobileGateway.mobileAuth, handleDevicesList);
    r.get(`${prefix}/push/status`, handlePushStatus);
}

mountRoutes(router, '/mobile/v1');
mountRoutes(v1AliasRouter, '/mobile');

module.exports = router;
module.exports.v1AliasRouter = v1AliasRouter;
