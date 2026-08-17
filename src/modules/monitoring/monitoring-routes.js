/**
 * Monitoring Center API Routes
 *
 * Extracted from server.js (Phase 7.7 — Low-Risk Extraction).
 * Thin wrapper over `monitoringCenter`.
 *
 * Uses the shared legacy `auth` and `requireRole` middleware from
 * `src/middleware/legacy-auth.js`, which EXACTLY replicates server.js's
 * original auth/authorization contracts.
 *
 * Route order and middleware order preserved exactly as in server.js.
 */
const { Router } = require('express');
const monitoringCenter = require('../../../monitoring-center');
const { auth, requireRole } = require('../../middleware/legacy-auth');

const router = Router();

// ===== Monitoring Center API =====

// GET /api/monitoring - Full monitoring report
router.get("/monitoring", auth, requireRole("admin"), async (req, res) => {
    try {
        const report = await monitoringCenter.getMonitoringReport();
        res.json(report);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/monitoring/server - Server health & resources
router.get("/monitoring/server", auth, requireRole("admin"), (req, res) => {
    res.json({
        health: monitoringCenter.getServerHealth(),
        cpu: monitoringCenter.getCPUUsage(),
        ram: monitoringCenter.getRAMUsage()
    });
});

// GET /api/monitoring/database - Database status
router.get("/monitoring/database", auth, requireRole("admin"), async (req, res) => {
    const status = await monitoringCenter.getDatabaseStatus();
    res.json(status);
});

// GET /api/monitoring/redis - Redis status
router.get("/monitoring/redis", auth, requireRole("admin"), async (req, res) => {
    const status = await monitoringCenter.getRedisStatus();
    res.json(status);
});

// GET /api/monitoring/queue - Queue status
router.get("/monitoring/queue", auth, requireRole("admin"), async (req, res) => {
    const status = await monitoringCenter.getQueueStatus();
    res.json(status);
});

// GET /api/monitoring/api - API status
router.get("/monitoring/api", auth, requireRole("admin"), async (req, res) => {
    const status = await monitoringCenter.getAPIStatus();
    res.json(status);
});

// GET /api/monitoring/errors - Error tracking
router.get("/monitoring/errors", auth, requireRole("admin"), (req, res) => {
    const { limit = 20, from } = req.query;
    const errors = monitoringCenter.getErrors({ limit: parseInt(limit), from });
    res.json(errors);
});

// GET /api/monitoring/security-alerts - Security alerts
router.get("/monitoring/security-alerts", auth, requireRole("admin"), (req, res) => {
    const { limit = 20, severity } = req.query;
    const alerts = monitoringCenter.getSecurityAlerts({ limit: parseInt(limit), severity });
    res.json(alerts);
});

// GET /api/monitoring/uptime - Uptime monitoring
router.get("/monitoring/uptime", auth, requireRole("admin"), async (req, res) => {
    const stats = await monitoringCenter.getUptimeStats();
    res.json(stats);
});

module.exports = router;