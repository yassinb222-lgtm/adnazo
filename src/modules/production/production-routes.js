/**
 * Production Admin Routes (Phase 16.0)
 */
const { Router } = require('express');
const { auth, requireAdmin } = require('../../middleware/auth');
const productionPlatform = require('../../production');
const { assertSafeBackupName } = require('../../production/backup-integrity');

const router = Router();

router.get('/production/status', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, audit: productionPlatform.productionAudit.runFullAudit() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/production/security', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, ...productionPlatform.securityHardening.runOwaspAudit() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/production/database', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, report: productionPlatform.databaseOptimizer.getOptimizationReport() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/production/database/indexes', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, result: productionPlatform.databaseOptimizer.applySafeIndexes() });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.get('/production/cache', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, cache: productionPlatform.cacheOptimizer.optimizeCaches() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/production/monitoring', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, ...productionPlatform.monitoringService.getDashboardSummary(), alerts: productionPlatform.monitoringService.getAlerts() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/production/backup', auth, requireAdmin, async (req, res) => {
    try {
        const snap = await productionPlatform.backupOrchestrator.createSnapshot(req.body && req.body.label);
        const ok = Boolean(snap && snap.success);
        res.status(ok ? 201 : 500).json({
            success: ok,
            backup: snap,
            disaster_recovery_ready: Boolean(snap && snap.disaster_recovery_ready)
        });
    } catch (err) {
        const status = err.code === 'BACKUP_IN_PROGRESS' ? 409 : 500;
        res.status(status).json({ success: false, error: err.message });
    }
});

router.get('/production/backups', auth, requireAdmin, (req, res) => {
    try {
        res.json({ success: true, ...productionPlatform.backupOrchestrator.getBackupStatus(), backups: productionPlatform.backupOrchestrator.listBackups() });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.post('/production/backup/validate', auth, requireAdmin, (req, res) => {
    try {
        assertSafeBackupName(req.body && req.body.name);
        res.json({ success: true, validation: productionPlatform.backupOrchestrator.validateRecovery(req.body.name) });
    } catch (err) {
        res.status(400).json({ success: false, error: err.message });
    }
});

router.post('/production/backup/restore-drill', auth, requireAdmin, async (req, res) => {
    try {
        assertSafeBackupName(req.body && req.body.name);
        const drill = await productionPlatform.backupOrchestrator.restoreDrill(req.body.name);
        res.json({ success: true, drill });
    } catch (err) {
        const status = err.code === 'BACKUP_PATH_TRAVERSAL' || err.code === 'BACKUP_NAME_INVALID' ? 400 : 500;
        res.status(status).json({ success: false, error: err.message });
    }
});

module.exports = router;
