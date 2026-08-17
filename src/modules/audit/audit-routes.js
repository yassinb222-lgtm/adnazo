/**
 * Audit Logs API Routes
 *
 * Extracted from server.js (Phase 7.6 — Low-Risk Extraction).
 * Thin wrapper over `auditLogService`.
 *
 * Uses the shared legacy `auth` and `requireRole` middleware from
 * `src/middleware/legacy-auth.js`, which EXACTLY replicates server.js's
 * original auth/authorization contracts (plain `{ message }` error shapes).
 *
 * Route order is preserved exactly as it was in server.js:
 *   /audit-logs, /audit-logs/stats, /audit-logs/:id, /audit-logs/export, /my-audit-logs
 */
const { Router } = require('express');
const auditLogService = require('../../../audit-log-service');
const { auth, requireRole } = require('../../middleware/legacy-auth');

const router = Router();

// ===== Audit Logs API =====

// GET /api/audit-logs - Get audit logs with filters
router.get("/audit-logs", auth, requireRole("admin"), async (req, res) => {
    try {
        const { event_type, user_id, entity_type, entity_id, severity, status, from, to, limit = 50, offset = 0 } = req.query;
        const logs = await auditLogService.getAuditLogs({
            eventType: event_type,
            userId: user_id,
            entityType: entity_type,
            entityId: entity_id,
            severity,
            status,
            from,
            to,
            limit: Math.min(parseInt(limit) || 50, 100),
            offset: parseInt(offset) || 0
        });
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/audit-logs/stats - Get audit log statistics
router.get("/audit-logs/stats", auth, requireRole("admin"), async (req, res) => {
    try {
        const stats = await auditLogService.getAuditLogStats();
        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/audit-logs/:id - Get a single audit log
router.get("/audit-logs/:id", auth, requireRole("admin"), async (req, res) => {
    try {
        const log = await auditLogService.getAuditLogById(req.params.id);
        if (!log) return res.status(404).json({ message: "Audit log not found" });
        res.json(log);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/audit-logs/export - Export audit logs
router.get("/audit-logs/export", auth, requireRole("admin"), async (req, res) => {
    try {
        const { from, to, event_type } = req.query;
        const logs = await auditLogService.exportAuditLogs({ from, to, eventType: event_type });
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/my-audit-logs - Get current user's audit logs
router.get("/my-audit-logs", auth, async (req, res) => {
    try {
        const logs = await auditLogService.getAuditLogs({
            userId: req.user.id,
            limit: 50
        });
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;