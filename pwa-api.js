const express = require("express");
const crypto = require("crypto");
const pool = require("./db");

const router = express.Router();

// ===== Helper Functions =====

// Generate API token for mobile apps
function generateApiToken(userId, platform) {
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30 days
    return { token, expiresAt };
}

// Parse device info from user agent
function parseDeviceInfo(deviceInfo = {}) {
    const ua = deviceInfo.userAgent || "";
    return {
        isMobile: /Mobi|Android|iPhone|iPad|iPod/i.test(ua),
        isTablet: /iPad|Android(?!.*Mobile)/i.test(ua),
        isDesktop: !/Mobi|Android|iPhone|iPad|iPod/i.test(ua),
        isMobileInt: /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 1 : 0,
        isTabletInt: /iPad|Android(?!.*Mobile)/i.test(ua) ? 1 : 0,
        isStandaloneInt: deviceInfo.isStandalone ? 1 : 0,
        platform: deviceInfo.platform ||
            (ua.includes("iPhone") || ua.includes("iPad") ? "iOS" :
             ua.includes("Android") ? "Android" :
             ua.includes("Windows") ? "Windows" :
             ua.includes("Mac") ? "macOS" : "Unknown"),
        osVersion: ua.includes("iPhone OS") ? ua.match(/iPhone OS (\d+_\d+)/)?.[1]?.replace(/_/g, ".") :
                   ua.includes("Android") ? ua.match(/Android (\d+(?:\.\d+)*)/)?.[1] : "Unknown",
        browser: ua.includes("Chrome") ? "Chrome" :
                 ua.includes("Safari") && !ua.includes("Chrome") ? "Safari" :
                 ua.includes("Firefox") ? "Firefox" :
                 ua.includes("Edg") ? "Edge" : "Unknown",
        screenSize: deviceInfo.screenSize || "Unknown",
        language: deviceInfo.language || "Unknown",
        isStandalone: deviceInfo.isStandalone || false
    };
}

// ===== PWA Endpoints =====

// Register service worker endpoint (health check)
router.get("/api/pwa/health", (req, res) => {
    res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        version: "1.0.0",
        name: "Adnazo PWA",
        features: ["installable", "offline", "push-notifications", "splash-screen"]
    });
});

// Track install event
router.post("/api/pwa/track-install", async (req, res) => {
    try {
        const deviceInfo = parseDeviceInfo(req.body?.deviceInfo || {});
        const userId = req.body?.userId || req.user?.id || null;

        // Check if device already tracked
        const deviceKey = req.body?.deviceInfo?.screenSize || "";
        const existing = await pool.query(
            "SELECT * FROM installed_devices WHERE user_id = $1 AND screen_size = $2 AND platform = $3 LIMIT 1",
            [userId, deviceInfo.screenSize, deviceInfo.platform]
        );

        if (existing.rows.length > 0) {
            // Update last active
            await pool.query(
                "UPDATE installed_devices SET last_active_at = CURRENT_TIMESTAMP WHERE id = $1",
                [existing.rows[0].id]
            );
            return res.json({ message: "Device already tracked", device: existing.rows[0] });
        }

        const result = await pool.query(
            `INSERT INTO installed_devices (
                user_id, device_type, platform, os_version, browser,
                screen_size, language, is_standalone, is_tablet, is_mobile,
                app_version, install_source
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
            [
                userId,
                deviceInfo.isMobile ? "mobile" : deviceInfo.isTablet ? "tablet" : "desktop",
                deviceInfo.platform,
                deviceInfo.osVersion,
                deviceInfo.browser,
                deviceInfo.screenSize,
                deviceInfo.language,
                deviceInfo.isStandaloneInt,
                deviceInfo.isTabletInt,
                deviceInfo.isMobileInt,
                "1.0.0",
                req.body?.installSource || "web"
            ]
        );

        res.json({ message: "Install tracked", device: result.rows[0] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Track page view / mobile traffic
router.post("/api/pwa/track-traffic", async (req, res) => {
    try {
        const { pagePath, eventType = "page_view", sessionId } = req.body || {};
        const deviceInfo = parseDeviceInfo(req.body?.deviceInfo || {});
        const userId = req.body?.userId || req.user?.id || null;

        const result = await pool.query(
            `INSERT INTO mobile_traffic (
                user_id, device_type, platform, page_path, event_type,
                screen_size, is_standalone, session_id
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [
                userId,
                deviceInfo.isMobile ? "mobile" : deviceInfo.isTablet ? "tablet" : "desktop",
                deviceInfo.platform,
                pagePath || req.path,
                eventType,
                deviceInfo.screenSize,
                deviceInfo.isStandaloneInt,
                sessionId || null
            ]
        );

        res.json({ message: "Traffic tracked", traffic: result.rows[0] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Register push notification subscription
router.post("/api/push/subscribe", async (req, res) => {
    try {
        const { subscription, deviceInfo = {} } = req.body || {};

        if (!subscription || !subscription.endpoint) {
            return res.status(400).json({ error: "Invalid subscription data" });
        }

        const endpoint = subscription.endpoint;
        const existing = await pool.query(
            "SELECT * FROM push_subscriptions WHERE endpoint = $1",
            [endpoint]
        );

        const parsedDevice = parseDeviceInfo(deviceInfo);

        if (existing.rows.length > 0) {
            // Update existing subscription
            const result = await pool.query(
                `UPDATE push_subscriptions SET
                    p256dh = $1, auth = $2, is_active = true,
                    device_info = $3, platform = $4, updated_at = CURRENT_TIMESTAMP
                WHERE endpoint = $5 RETURNING *`,
                [
                    subscription.keys?.p256dh || "",
                    subscription.keys?.auth || "",
                    JSON.stringify(deviceInfo),
                    parsedDevice.platform,
                    endpoint
                ]
            );
            return res.json({ message: "Subscription updated", subscription: result.rows[0] });
        }

        // Create new subscription
        const result = await pool.query(
            `INSERT INTO push_subscriptions (
                user_id, endpoint, p256dh, auth, device_info, user_agent, platform
            ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [
                req.body?.userId || req.user?.id || null,
                endpoint,
                subscription.keys?.p256dh || "",
                subscription.keys?.auth || "",
                JSON.stringify(deviceInfo),
                deviceInfo.userAgent || "",
                parsedDevice.platform
            ]
        );

        res.json({ message: "Subscription saved", subscription: result.rows[0] });
    } catch (err) {
        // Handle duplicate endpoint errors gracefully
        if (err.code === "SQLITE_CONSTRAINT" || err.code === "23505") {
            return res.json({ message: "Subscription already exists" });
        }
        res.status(500).json({ error: err.message });
    }
});

// Unsubscribe from push notifications
router.post("/api/push/unsubscribe", async (req, res) => {
    try {
        const { endpoint } = req.body || {};
        if (!endpoint) {
            return res.status(400).json({ error: "Endpoint is required" });
        }

        await pool.query(
            "UPDATE push_subscriptions SET is_active = false WHERE endpoint = $1",
            [endpoint]
        );

        res.json({ message: "Unsubscribed successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Send push notification (demo webhook)
router.post("/api/push/send", async (req, res) => {
    try {
        const { userId, title, body, type = "general", data = {}, filter } = req.body || {};

        // Build query based on filter
        let query = `
            SELECT ps.*, u.email, u.name
            FROM push_subscriptions ps
            LEFT JOIN users u ON ps.user_id = u.id
            WHERE ps.is_active = true
        `;
        const params = [];

        if (userId) {
            params.push(userId);
            query += ` AND ps.user_id = $${params.length}`;
        }

        if (filter?.platform) {
            params.push(filter.platform);
            query += ` AND ps.platform = $${params.length}`;
        }

        if (filter?.deviceType) {
            params.push(filter.deviceType);
            query += ` AND ps.device_info LIKE $${params.length}`;
        }

        const result = await pool.query(query, params);

        // Log the push notifications
        for (const sub of result.rows) {
            await pool.query(
                `INSERT INTO push_notification_logs (
                    user_id, subscription_id, notification_type, title, body, data, status
                ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [
                    sub.user_id,
                    sub.id,
                    type,
                    title || "Adnazo Notification",
                    body || "You have a new notification",
                    JSON.stringify(data),
                    "queued"
                ]
            );
        }

        res.json({
            message: `Notifications queued for ${result.rows.length} subscribers`,
            subscriberCount: result.rows.length,
            subscribers: result.rows.map(s => ({
                id: s.id,
                endpoint: `${s.endpoint.substring(0, 50)}...`,
                platform: s.platform,
                user: s.name || s.email
            }))
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Mobile API Endpoints =====

// Generate API token for mobile app
router.post("/api/mobile/token", async (req, res) => {
    try {
        const { deviceId, platform = "unknown", appVersion = "1.0.0" } = req.body || {};
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({ error: "Authentication required" });
        }

        const { token, expiresAt } = generateApiToken(userId, platform);

        const result = await pool.query(
            `INSERT INTO api_tokens (user_id, token, token_type, device_id, platform, app_version, expires_at)
             VALUES ($1, $2, 'mobile', $3, $4, $5, $6) RETURNING *`,
            [userId, token, deviceId || null, platform, appVersion, expiresAt]
        );

        res.json({
            token: result.rows[0].token,
            expiresAt: result.rows[0].expires_at,
            tokenType: "Bearer"
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Revoke API token
router.post("/api/mobile/revoke", async (req, res) => {
    try {
        const { token } = req.body || {};
        if (!token) {
            return res.status(400).json({ error: "Token is required" });
        }

        await pool.query(
            "UPDATE api_tokens SET revoked = true WHERE token = $1",
            [token]
        );

        res.json({ message: "Token revoked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mobile API root endpoint
router.get("/api/mobile", (req, res) => {
    res.json({
        name: "Adnazo Mobile API",
        version: "1.0.0",
        endpoints: {
            auth: {
                login: "POST /api/mobile/auth/login",
                register: "POST /api/mobile/auth/register",
                refresh: "POST /api/mobile/auth/refresh"
            },
            ads: {
                list: "GET /api/mobile/ads?page=1&limit=20&category=&search=&sort=",
                details: "GET /api/mobile/ads/:id",
                create: "POST /api/mobile/ads",
                update: "PUT /api/mobile/ads/:id"
            },
            categories: "GET /api/mobile/categories",
            brands: "GET /api/mobile/brands",
            search: "GET /api/mobile/search?q=&category=&brand=",
            notifications: {
                list: "GET /api/mobile/notifications",
                markRead: "PATCH /api/mobile/notifications/:id/read"
            },
            messages: {
                conversations: "GET /api/mobile/conversations",
                messages: "GET /api/mobile/conversations/:id/messages",
                send: "POST /api/mobile/conversations/:id/messages"
            },
            profile: {
                get: "GET /api/mobile/profile",
                update: "PUT /api/mobile/profile"
            },
            push: {
                subscribe: "POST /api/mobile/push/subscribe",
                unsubscribe: "POST /api/mobile/push/unsubscribe"
            }
        }
    });
});

// ===== PWA Dashboard Analytics API =====

// Get dashboard statistics
router.get("/api/pwa/dashboard", async (req, res) => {
    try {
        // Installed devices count
        const installedDevices = await pool.query(`
            SELECT
                COUNT(*) as total_devices,
                SUM(CASE WHEN is_mobile THEN 1 ELSE 0 END) as mobile_devices,
                SUM(CASE WHEN is_tablet THEN 1 ELSE 0 END) as tablet_devices,
                SUM(CASE WHEN device_type = 'desktop' THEN 1 ELSE 0 END) as desktop_devices,
                SUM(CASE WHEN is_standalone THEN 1 ELSE 0 END) as standalone_devices,
                COUNT(DISTINCT platform) as platforms_used
            FROM installed_devices
        `);

        // Push subscribers
        const pushSubscribers = await pool.query(`
            SELECT
                COUNT(*) as total_subscribers,
                COUNT(DISTINCT user_id) as unique_users,
                SUM(CASE WHEN is_active THEN 1 ELSE 0 END) as active_subscribers,
                COUNT(DISTINCT platform) as platforms
            FROM push_subscriptions
        `);

        // Mobile traffic
        const mobileTraffic = await pool.query(`
            SELECT
                COUNT(*) as total_visits,
                COUNT(DISTINCT session_id) as unique_sessions,
                COUNT(DISTINCT user_id) as unique_users,
                SUM(CASE WHEN device_type = 'mobile' THEN 1 ELSE 0 END) as mobile_visits,
                SUM(CASE WHEN device_type = 'tablet' THEN 1 ELSE 0 END) as tablet_visits,
                SUM(CASE WHEN device_type = 'desktop' THEN 1 ELSE 0 END) as desktop_visits
            FROM mobile_traffic
        `);

        // Traffic by device platform
        const trafficByPlatform = await pool.query(`
            SELECT platform, COUNT(*) as count
            FROM mobile_traffic
            GROUP BY platform
            ORDER BY count DESC
            LIMIT 10
        `);

        // Traffic by day (last 7 days)
        const trafficByDay = await pool.query(`
            SELECT
                date(timestamp) as date,
                COUNT(*) as visits,
                COUNT(DISTINCT user_id) as users
            FROM mobile_traffic
            WHERE timestamp >= datetime('now', '-7 days')
            GROUP BY date(timestamp)
            ORDER BY date DESC
        `);

        // Recent installed devices
        const recentDevices = await pool.query(`
            SELECT
                device_type, platform, os_version, browser,
                screen_size, is_standalone, created_at
            FROM installed_devices
            ORDER BY created_at DESC
            LIMIT 10
        `);

        // Recent push notifications sent
        const recentPushLogs = await pool.query(`
            SELECT
                notification_type, title, status, sent_at
            FROM push_notification_logs
            ORDER BY sent_at DESC
            LIMIT 10
        `);

        // PWA analytics events
        const analyticsEvents = await pool.query(`
            SELECT event_type, COUNT(*) as count
            FROM pwa_analytics
            GROUP BY event_type
            ORDER BY count DESC
            LIMIT 20
        `);

        res.json({
            summary: {
                installedDevices: {
                    total: Number(installedDevices.rows[0].total_devices || 0),
                    mobile: Number(installedDevices.rows[0].mobile_devices || 0),
                    tablet: Number(installedDevices.rows[0].tablet_devices || 0),
                    desktop: Number(installedDevices.rows[0].desktop_devices || 0),
                    standalone: Number(installedDevices.rows[0].standalone_devices || 0),
                    platforms: Number(installedDevices.rows[0].platforms_used || 0)
                },
                pushSubscribers: {
                    total: Number(pushSubscribers.rows[0].total_subscribers || 0),
                    uniqueUsers: Number(pushSubscribers.rows[0].unique_users || 0),
                    active: Number(pushSubscribers.rows[0].active_subscribers || 0),
                    platforms: Number(pushSubscribers.rows[0].platforms || 0)
                },
                mobileTraffic: {
                    totalVisits: Number(mobileTraffic.rows[0].total_visits || 0),
                    uniqueSessions: Number(mobileTraffic.rows[0].unique_sessions || 0),
                    uniqueUsers: Number(mobileTraffic.rows[0].unique_users || 0),
                    mobile: Number(mobileTraffic.rows[0].mobile_visits || 0),
                    tablet: Number(mobileTraffic.rows[0].tablet_visits || 0),
                    desktop: Number(mobileTraffic.rows[0].desktop_visits || 0)
                }
            },
            trafficByPlatform: trafficByPlatform.rows.map(r => ({
                platform: r.platform || "Unknown",
                count: Number(r.count || 0)
            })),
            trafficByDay: trafficByDay.rows.map(r => ({
                date: r.date,
                visits: Number(r.visits || 0),
                users: Number(r.users || 0)
            })),
            recentDevices: recentDevices.rows,
            recentPushLogs: recentPushLogs.rows,
            analyticsEvents: analyticsEvents.rows.map(r => ({
                event: r.event_type,
                count: Number(r.count || 0)
            }))
        });
    } catch (err) {
        // Return empty stats if tables don't exist yet
        res.json({
            summary: {
                installedDevices: { total: 0, mobile: 0, tablet: 0, desktop: 0, standalone: 0, platforms: 0 },
                pushSubscribers: { total: 0, uniqueUsers: 0, active: 0, platforms: 0 },
                mobileTraffic: { totalVisits: 0, uniqueSessions: 0, uniqueUsers: 0, mobile: 0, tablet: 0, desktop: 0 }
            },
            trafficByPlatform: [],
            trafficByDay: [],
            recentDevices: [],
            recentPushLogs: [],
            analyticsEvents: [],
            error: err.message
        });
    }
});

// Track PWA analytics event
router.post("/api/pwa/analytics", async (req, res) => {
    try {
        const { eventType, eventData, deviceInfo, sessionId } = req.body || {};
        const userId = req.user?.id || null;

        await pool.query(
            `INSERT INTO pwa_analytics (user_id, event_type, event_data, device_info, session_id)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                userId,
                eventType || "unknown",
                eventData ? JSON.stringify(eventData) : null,
                deviceInfo ? JSON.stringify(deviceInfo) : null,
                sessionId || null
            ]
        );

        res.json({ message: "Analytics event recorded" });
    } catch (err) {
        res.json({ message: "Analytics event recorded (non-critical)" });
    }
});

module.exports = router;