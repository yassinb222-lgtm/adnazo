/**
 * Production operations admin routes (Phase 7.12)
 * GET /api/admin/system/health|metrics|backups|readiness
 */
const path = require("path");
const { Router } = require("express");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const {
    getHealth,
    getMetrics,
    getBackups,
    getReadiness
} = require("./operations-core");
const { installErrorHooks, getRecentErrors } = require("./error-hooks");

installErrorHooks();

const router = Router();
const adminOnly = [auth, requireCurrentAdmin];

router.get("/admin/system/health", ...adminOnly, async (req, res) => {
    try {
        const health = await getHealth();
        res.json({
            ...health,
            recent_errors: getRecentErrors(5)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/admin/system/metrics", ...adminOnly, (req, res) => {
    try {
        res.json(getMetrics());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/admin/system/backups", ...adminOnly, (req, res) => {
    try {
        res.json(getBackups());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/admin/system/readiness", ...adminOnly, async (req, res) => {
    try {
        res.json(await getReadiness());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/admin/system/dashboard", ...adminOnly, async (req, res) => {
    try {
        const [health, readiness] = await Promise.all([getHealth(), getReadiness()]);
        res.json({
            health,
            metrics: getMetrics(),
            backups: getBackups(),
            readiness,
            recent_errors: getRecentErrors(10)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.DASHBOARD_FILE = path.join(__dirname, "..", "..", "..", "admin-operations-dashboard.html");
