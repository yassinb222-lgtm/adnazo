/* Mobile Module */
const { Router } = require("express");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const bcrypt = require("bcrypt");
const pool = require("../../../db");
const { db } = require("../../../db");
const mobileBackendService = require("../../../mobile-backend-service");
const { ensureAdsMedia, ensureProductsMedia } = require("../../placeholder-media");
const { revokeToken } = require("../../middleware/security");

const router = Router();
const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

function extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return null;
    if (authHeader.startsWith("Bearer ")) return authHeader.slice(7);
    return authHeader;
}

// POST /api/mobile/register-device - Register a mobile device
router.post(
    "/mobile/register-device",
    auth,
    (req, res) => {
        const {
            device_uuid,
            device_name,
            platform,
            app_version
        } = req.body;

        const result = db.prepare(`
            INSERT INTO mobile_devices
            (
                user_id,
                device_uuid,
                device_name,
                platform,
                app_version,
                last_seen
            )
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        `).run(
            req.user.id,
            device_uuid,
            device_name,
            platform,
            app_version
        );

        res.json({
            success: true,
            deviceId: result.lastInsertRowid
        });
    }
);

// POST /api/mobile/login - Mobile login
router.post("/mobile/login", async (req, res) => {
    try {
        const { email, password, device_id } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "email and password are required" });
        }
        const user = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
        if (user.rows.length === 0) {
            return res.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
        }
        const validPassword = await bcrypt.compare(password, user.rows[0].password);
        if (!validPassword) {
            return res.status(401).json({ message: INVALID_CREDENTIALS_MESSAGE });
        }
        const tokens = mobileBackendService.createAuthTokens(user.rows[0].id, device_id || null);
        res.json({ user: { id: user.rows[0].id, full_name: user.rows[0].full_name, email: user.rows[0].email }, ...tokens });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/logout - Mobile logout
router.post("/mobile/logout", auth, async (req, res) => {
    try {
        const token = extractBearerToken(req);
        if (token) {
            await revokeToken(token);
        }
        const { device_id } = req.body;
        if (device_id) {
            mobileBackendService.logoutDevice(device_id);
            mobileBackendService.deactivateDevice(device_id);
        }
        res.json({ message: "Logged out successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/refresh-token - Refresh mobile access token
router.post("/mobile/refresh-token", async (req, res) => {
    try {
        const { refresh_token } = req.body;
        if (!refresh_token) {
            return res.status(400).json({ message: "refresh_token is required" });
        }
        const tokens = mobileBackendService.refreshAuthTokens(refresh_token);
        if (!tokens) {
            return res.status(401).json({ message: "Invalid refresh token" });
        }
        res.json(tokens);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/fcm-token - Save FCM token
router.post("/mobile/fcm-token", auth, async (req, res) => {
    try {
        const { fcm_token, device_id, platform } = req.body;
        if (!fcm_token) {
            return res.status(400).json({ message: "fcm_token is required" });
        }
        const result = mobileBackendService.saveFcmToken(req.user.id, device_id, fcm_token, platform);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/mobile/config - Get mobile app configuration
router.get("/mobile/config", async (req, res) => {
    try {
        const config = mobileBackendService.getMobileConfig();
        res.json(config);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/mobile/version - Get app version info
router.get(
    "/mobile/version",
    (req, res) => {
        const version = db.prepare(`
            SELECT *
            FROM mobile_app_versions
            ORDER BY id DESC
            LIMIT 1
        `).get();

        res.json(version);
    }
);

// POST /api/mobile/analytics - Track mobile analytics
router.post(
    "/mobile/analytics",
    auth,
    (req, res) => {
        const {
            device_id,
            event_name,
            event_value
        } = req.body;

        db.prepare(`
            INSERT INTO mobile_analytics
            (
                user_id,
                device_id,
                event_name,
                event_value
            )
            VALUES (?, ?, ?, ?)
        `).run(
            req.user.id,
            device_id,
            event_name,
            JSON.stringify(event_value)
        );

        res.json({ success: true });
    }
);

// GET /api/mobile/sync - Get offline sync data
router.get("/mobile/sync", auth, async (req, res) => {
    try {
        const ads = await pool.query("SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false) LIMIT 50");
        const products = await pool.query("SELECT * FROM products LIMIT 50");
        const messages = mobileBackendService.getMobileMessages(req.user.id);
        const caches = mobileBackendService.getOfflineCache(req.user.id);

        const syncData = {
            ads: ensureAdsMedia(ads.rows),
            products: ensureProductsMedia(products.rows),
            messages,
            caches,
            synced_at: new Date().toISOString()
        };

        mobileBackendService.saveOfflineCache(req.user.id, 'ads', syncData.ads);
        mobileBackendService.saveOfflineCache(req.user.id, 'products', syncData.products);
        mobileBackendService.saveOfflineCache(req.user.id, 'messages', syncData.messages);

        res.json(syncData);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/deep-link - Create a deep link
router.post("/mobile/deep-link", async (req, res) => {
    try {
        const { target_type, target_id } = req.body;
        if (!target_type || !target_id) {
            return res.status(400).json({ message: "target_type and target_id are required" });
        }
        const link = mobileBackendService.createDeepLink(target_type, target_id);
        res.status(201).json(link);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/mobile/deep-link/:code - Get deep link
router.get("/mobile/deep-link/:code", async (req, res) => {
    try {
        const link = mobileBackendService.getDeepLink(req.params.code);
        if (!link) {
            return res.status(404).json({ message: "Deep link not found" });
        }
        res.json(link);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/qr-code - Generate QR code
router.post("/mobile/qr-code", async (req, res) => {
    try {
        const { entity_type, entity_id } = req.body;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        const qr = mobileBackendService.generateQrCode(entity_type, entity_id);
        res.status(201).json(qr);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/mobile/qr-code/:id - Get QR code
router.get("/mobile/qr-code/:id", async (req, res) => {
    try {
        const qr = mobileBackendService.getQrCode(req.params.id);
        if (!qr) {
            return res.status(404).json({ message: "QR code not found" });
        }
        res.json(qr);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/messages - Create a mobile message
router.post("/mobile/messages", auth, async (req, res) => {
    try {
        const { message_type, title, body, data } = req.body;
        if (!message_type || !title) {
            return res.status(400).json({ message: "message_type and title are required" });
        }
        const result = mobileBackendService.createMobileMessage(req.user.id, message_type, title, body, data);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/mobile/messages - Get user's mobile messages
router.get("/mobile/messages", auth, async (req, res) => {
    try {
        const messages = mobileBackendService.getMobileMessages(req.user.id);
        res.json(messages);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/mobile/update-version - Update app version (admin)
router.post("/mobile/update-version", auth, requireRole("admin"), async (req, res) => {
    try {
        const { platform, min_version, latest_version, update_url, is_force_update } = req.body;
        if (!platform || !min_version || !latest_version) {
            return res.status(400).json({ message: "platform, min_version, and latest_version are required" });
        }
        const result = mobileBackendService.updateAppVersion(platform, min_version, latest_version, update_url, is_force_update);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;